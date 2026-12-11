# The fiber ribbons as their fibers, carried from the Unreal film build (12/10/2026; Tools/blender_hd/cpo_ribbon_hd.py
# there, 12/05/2026). Run by build-cpo.py in its own globals, in place of its flat-strip ribbon().
#
# One ridge per fiber across the top (an arc of 65 degrees each side of the fiber's crown, RIBBON_SEG segments),
# valleys between them at the flat ribbon's top plane, a flat underside, smooth along its length and creased at the
# valleys. The path, the width and the UVs are the flat ribbon's (u across the ribbon, v along it), so the ribbon
# texture's one stripe per fiber lands on the ridges and the light paths that ride the route lie on them.

RIBBON_SEG = 2


def ribbon(name, lanes, mat, role, half=.127, thick=.006):
    rounded = [round_corners(l) for l in lanes]
    center = [[sum(r[i][j] for r in rounded) / len(rounded) for j in range(3)] for i in range(len(rounded[0]))]
    side = Vector(rounded[-1][0]) - Vector(rounded[0][0]); side.normalize()
    pitch = RP['fiberPitch']
    nf = max(1, round((2 * half + .004) / pitch))       # 8 for an engine's ribbon (half = 4 pitches less 0.002)
    w = 2 * half / nf
    A, SEG = math.radians(65), RIBBON_SEG
    rho = (w / 2) / math.sin(A)
    y0 = thick / 2                                       # the valleys: the website ribbon's top plane
    prof = []                                            # (across, up, u) round the section: the top left to right, then the underside
    for k in range(nf):
        sk = -half + (k + .5) * w
        for s in range(SEG + (1 if k == nf - 1 else 0)):
            th = -A + 2 * A * s / SEG
            x = sk + rho * math.sin(th)
            prof.append((x, y0 + rho * (math.cos(th) - math.cos(A)), (x + half) / (2 * half)))
    low = -thick / 2 - .004
    prof += [(half, low, 1.0), (-half, low, 0.0)]
    n, m = len(center), len(prof)
    verts, prev = [], None
    for i, c in enumerate(center):
        a = Vector(center[max(0, i - 1)]); b = Vector(center[min(n - 1, i + 1)]); d = (b - a).normalized()
        nrm = d.cross(side).normalized()
        # the website flips the normal by its sign in y, which jumps where a ribbon stands upright; a box does not
        # care, a ribbon with a top does: keep the side the last point had
        if (prev is None and nrm.y < 0) or (prev is not None and nrm.dot(prev) < 0):
            nrm = -nrm
        prev = nrm
        c = Vector(c)
        for x, y, u in prof:
            verts.append(world(tuple(c + side * x + nrm * y)))
    faces = []
    for i in range(n - 1):
        o, p = m * i, m * (i + 1)
        for k in range(m):
            k2 = (k + 1) % m
            faces.append((o + k, o + k2, p + k2, p + k))
    faces.append(tuple(reversed(range(m)))); faces.append(tuple(range(m * (n - 1), m * n)))
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(verts, [], faces); mesh.update()
    layer = mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        poly.use_smooth = True
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            layer.data[li].uv = (prof[vi % m][2], (vi // m) / (n - 1))
    try:
        mesh.set_sharp_from_angle(angle=math.radians(50))   # the valleys and the section's corners stay creased
    except Exception:
        pass
    o = bpy.data.objects.new(name, mesh); S.collection.objects.link(o); o.parent = groups[role]; mesh.materials.append(mat)
    return o
