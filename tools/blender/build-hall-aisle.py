"""The data hall's cold-aisle kit (12/22/2026): strip lamps, the yellow fiber duct with its outlets and roof brackets, wire
baskets with their cord bundles and trapezes, aisle sign blades, the coolant unit's lower doors, a service cart and a
step ladder. Representative set dressing after the Unreal build's aisle (its Tools/blender_hd/aisle_kit.py), redrawn
lean for the web: no bevel modifiers, basket wires as three-sided prisms, the doors' perforation left to a texture the
viewer draws. No vendor names or marks, no figures. Everything here is drawn by this script; nothing is imported.

Meters, in the viewer's axes: x along the row, y up, z across (toward the row's front where a piece belongs to a row).
Where the pieces stand is not in this file: src/scenes/hall-aisle-plan.js and hall-aisle-kit.js place them, and the
sizes that must agree with that plan are named where they are used (DUCT, BASKET, LAMP).

  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P tools/blender/build-hall-aisle.py
  node tools/compress-models.mjs public/models/hall-aisle.glb        then bump ?v= in src/scenes/hall-aisle-kit.js
"""
import bpy, math, pathlib, random
from mathutils import Vector, Matrix
HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parent.parent
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
S = bpy.context.scene; S.unit_settings.system = 'METRIC'
TAU = math.tau


# ---- materials: the viewer keys its own by these names (hall-aisle-kit.js), so the colours here are the record, not the look
def lin(c): return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
MATS = {}
def mat(name, hexv, metal=0, rough=.5, emission=0):
    c = tuple(lin(int(hexv[i:i + 2], 16) / 255) for i in (1, 3, 5))
    m = bpy.data.materials.new(name); m.use_nodes = True; m.diffuse_color = (*c, 1); m.use_backface_culling = True
    p = m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value = (*c, 1)
    p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    if emission: p.inputs['Emission Color'].default_value = (*c, 1); p.inputs['Emission Strength'].default_value = emission
    MATS[name] = m
mat('Aluminium', '#b8bfc6', .9, .35); mat('Lamp diffuser', '#f3f3f3', 0, .4, 3); mat('Galvanized', '#9ba3ab', .85, .42)
mat('Yellow fiber duct', '#b5911f', 0, .46); mat('Yellow fiber duct outlet', '#b5911f', 0, .46); MATS['Yellow fiber duct outlet'].use_backface_culling = False
mat('Cable black', '#1d1d1f', 0, .6); mat('Management blue', '#2f6fb5', 0, .55)
mat('Sign face', '#1d2938', 0, .55)
mat('Door graphite', '#3b3e43', .2, .5); mat('Door perforated', '#232528', .3, .55); mat('Door hardware', '#a4a6a9', .7, .5)
mat('Cart steel', '#50545a', .2, .5); mat('Rubber', '#1f1f1f', 0, .9); mat('Laptop shell', '#7c7d7e', .9, .4)
mat('Laptop keys', '#17181a', 0, .7); mat('Laptop screen', '#273f4b', 0, .3, 1); mat('Laptop text', '#c9d3da', 0, .4, 1)
mat('Lamp body', '#9a9fa5', .25, .6); mat('Tool case', '#2a2c30', .1, .6); mat('Carton', '#a9aaac', 0, .8); mat('Optical fiber jacket', '#d3b940', .1, .5)


# ---- geometry: one list of faces per (asset, material). A vertex is shared only where the surface is round (a prism's
# side, a tube), so with every face marked smooth the flats stay flat and the rounds shade round, with no modifiers.
PARTS, ORDER = {}, []
def part(asset, m):
    if asset not in ORDER: ORDER.append(asset)
    return PARTS.setdefault((asset, m), {'v': [], 'f': [], 'uv': [], 'has_uv': False})
def put(P, p, M=None, uv=(0, 0)):
    P['v'].append(tuple(M @ Vector(p)) if M else tuple(p)); P['uv'].append(uv); return len(P['v']) - 1
def face(asset, m, pts, uv=None, M=None):
    P = part(asset, m); P['f'].append(tuple(put(P, p, M, uv[i] if uv else (0, 0)) for i, p in enumerate(pts)))
    if uv: P['has_uv'] = True
def oriented(pts, out):    # the same polygon, wound so its normal looks along `out`
    a, b, c = Vector(pts[0]), Vector(pts[1]), Vector(pts[2])
    return list(pts) if (b - a).cross(c - b).dot(Vector(out)) > 0 else list(pts)[::-1]
def box(asset, m, c, d, skip='', M=None):
    # skip: faces left out, by axis letter (capital for the + side)
    x0, x1, y0, y1, z0, z1 = c[0] - d[0] / 2, c[0] + d[0] / 2, c[1] - d[1] / 2, c[1] + d[1] / 2, c[2] - d[2] / 2, c[2] + d[2] / 2
    F = {'X': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], 'x': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)],
         'Y': [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], 'y': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
         'Z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], 'z': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)]}
    for k, q in F.items():
        if k not in skip: face(asset, m, q, M=M)
def cbox(asset, m, c, d, ch=.003, M=None):
    # a box with its twelve edges chamfered: six faces, twelve edge strips, eight corner triangles, all flat
    h = (d[0] / 2, d[1] / 2, d[2] / 2); ch = min(ch, min(h) * .6)
    def P(s, ax): return tuple(c[k] + s[k] * (h[k] - (0 if k == ax else ch)) for k in range(3))
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            pts = []
            for su, sw in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                s = [0, 0, 0]; s[ax], s[u], s[w] = sg, su, sw; pts.append(P(s, ax))
            out = [0, 0, 0]; out[ax] = sg; face(asset, m, oriented(pts, out), M=M)
    for a in range(3):
        for b in range(a + 1, 3):
            e = 3 - a - b
            for sa in (-1, 1):
                for sb in (-1, 1):
                    q = []
                    for axf, se in ((a, -1), (a, 1), (b, 1), (b, -1)):
                        s = [0, 0, 0]; s[a], s[b], s[e] = sa, sb, se; q.append(P(s, axf))
                    out = [0, 0, 0]; out[a], out[b] = sa, sb; face(asset, m, oriented(q, out), M=M)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                s = (sx, sy, sz); face(asset, m, oriented([P(s, 0), P(s, 1), P(s, 2)], s), M=M)
def frame(ax):
    ax = Vector(ax).normalized(); u = Vector((0, 1, 0)).cross(ax)
    if u.length < 1e-4: u = Vector((1, 0, 0))
    u.normalize(); return ax, u, ax.cross(u)
def cyl(asset, m, p0, p1, r, n=8, caps='ab', r1=None, M=None):
    # a prism of n sides from p0 to p1, its side shaded round; caps: 'a' closes the p0 end, 'b' the p1 end
    p0, p1 = Vector(p0), Vector(p1); ax, u, w = frame(p1 - p0); r1 = r if r1 is None else r1
    ring = [u * math.cos(TAU * k / n) + w * math.sin(TAU * k / n) for k in range(n)]
    P = part(asset, m); ids = [(put(P, p0 + d * r, M), put(P, p1 + d * r1, M)) for d in ring]
    for k in range(n): (a0, a1), (b0, b1) = ids[k], ids[(k + 1) % n]; P['f'].append((a0, b0, b1, a1))
    if 'a' in caps: face(asset, m, [tuple(p0 + d * r) for d in reversed(ring)], M=M)
    if 'b' in caps: face(asset, m, [tuple(p1 + d * r1) for d in ring], M=M)
def tube(asset, m, pts, r, n=6, closed=False, caps='', M=None):
    # a round section swept along a polyline, the frame carried from point to point so it does not twist
    pts = [Vector(p) for p in pts]; N = len(pts); P = part(asset, m)
    def tan(i):
        if closed: return (pts[(i + 1) % N] - pts[i - 1]).normalized()
        return (pts[min(i + 1, N - 1)] - pts[max(i - 1, 0)]).normalized()
    prev = tan(0); _, u, w = frame(prev); rings = []
    for i in range(N):
        t = tan(i); u = prev.rotation_difference(t) @ u; w = t.cross(u).normalized(); u = w.cross(t).normalized(); prev = t
        rings.append([put(P, pts[i] + (u * math.cos(TAU * k / n) + w * math.sin(TAU * k / n)) * r, M) for k in range(n)])
    for i in range(N if closed else N - 1):
        A, B = rings[i], rings[(i + 1) % N]
        for k in range(n): P['f'].append((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
    if 'a' in caps: P['f'].append(tuple(reversed(rings[0])))
    if 'b' in caps: P['f'].append(tuple(rings[-1]))
def prism_y(asset, m, outline, y0, y1, top=True, bottom=True, skip=()):
    # a plan outline of (x, z) points, wound so the top looks up, raised from y0 to y1; skip: outline edges left open
    n = len(outline)
    if top: face(asset, m, [(x, y1, z) for x, z in outline])
    if bottom: face(asset, m, [(x, y0, z) for x, z in reversed(outline)])
    for i in range(n):
        if i in skip: continue
        (ax, az), (bx, bz) = outline[i], outline[(i + 1) % n]
        face(asset, m, [(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)])


AL, GV = 'Aluminium', 'Galvanized'

# ---- strip lamp: a suspended linear fitting, a satin aluminium channel (its own material: bare aluminium mirrors the
# rail light right above it and reads from overhead as a second lamp) over an opal diffuser that wraps the lower edge, so
# its glow shows from the side and from above as well as from below. Origin: the center of the diffuser's lower face.
# LAMP: 2.3 m long, 72 mm square (hall-aisle-plan.js fitting.length and .width).
A = 'AISLE_LAMP'; L, W, H, D = 2.3, .072, .072, .022
box(A, 'Lamp body', (0, (D + H) / 2, 0), (L, H - D, W))
box(A, 'Lamp diffuser', (0, D / 2, 0), (L - .012, D, W - .006), skip='Y')

# ---- one rod and one bar, drawn to length by the viewer: hanger rods, lamp and sign wires, the lamps' cross member.
# The rod is a unit hexagon prism from y 0 to 1, the bar a unit cube about its center.
cyl('KIT_ROD', GV, (0, 0, 0), (0, 1, 0), 1, n=6, caps='')
box('KIT_BAR', GV, (0, 0, 0), (1, 1, 1))

# ---- yellow fiber duct. DUCT: 0.10 high (raceway.height) and 0.23 wide, 10 mm short of raceway.width on the rack side:
# GB200's copper-era multimode risers stand 0.602 to 0.608 m from a row's centerline, and a wall at 0.61 with a lid
# overhanging it would have run through them. So the rack-side wall is at -0.11 (0.62 m from the centerline at the
# plan's 0.73), flush with its lid; the aisle side is at +0.12 with the 7 mm lid overhanging 10 mm.
# Origin: the underside, on the plan's centerline; -z is the rack side. A rack's module is one rack pitch long (0.6 m)
# with a bay cut in its rack-side edge where that rack's fiber riser passes (hall.js rackDrop: 0.255 m toward +x from
# the rack's center and 0.095 m to the rack side of the duct's centerline), so the riser and its flow pass through air.
# A is for a row whose front looks to +z; B, its mirror, for a row turned half a circle.
H, LID, OV, ZR, ZA = .10, .007, .010, -.11, .12
NX0, NX1, NZ = .215, .295, -.05
YD = 'Yellow fiber duct'
def duct_rack(A, sx):
    for y0, y1, za, top in ((0, H, ZA, False), (H, H + LID, ZA + OV, True)):
        o = [(-.3, za), (.3, za), (.3, ZR), (NX1, ZR), (NX1, NZ), (NX0, NZ), (NX0, ZR), (-.3, ZR)]
        if sx < 0: o = [(-x, z) for x, z in reversed(o)]
        n = len(o); ends = [i for i in range(n) if o[i][0] == o[(i + 1) % n][0] and abs(o[i][0]) == .3]
        prism_y(A, YD, o, y0, y1, top=top, skip=ends)       # open ends: the modules butt
duct_rack('DUCT_RACK_A', 1); duct_rack('DUCT_RACK_B', -1)
# the lid's molded crown: a raised middle with sloped shoulders, the length of the piece. It keeps clear of the riser's
# bay (its rack-side foot is 16 mm in front of it), so one section serves every piece; without it the duct read as a plain box
# beam from above. CROWN: how far it stands over the lid.
CROWN = .012
def crown(A, x0, x1):
    o = [(ZA + OV - .010, H + LID), (ZA + OV - .028, H + LID + CROWN), (NZ + .030, H + LID + CROWN), (NZ + .016, H + LID)]
    for (za, ya), (zb, yb) in zip(o, o[1:]): face(A, YD, oriented([(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], (0, 1, (za + zb) / 2 - .05 if ya != yb else 0)))
crown('DUCT_RACK_A', -.3, .3); crown('DUCT_RACK_B', -.3, .3)
# the plain run between rack groups and at the two ends: one meter from x 0 to 1, stretched to length by the viewer
box('DUCT_PLAIN', YD, (.5, H / 2, (ZA + ZR) / 2), (1, H, ZA - ZR), skip='Y')
box('DUCT_PLAIN', YD, (.5, H + LID / 2, (ZA + OV + ZR) / 2), (1, LID, ZA + OV - ZR))
crown('DUCT_PLAIN', 0, 1)
# a coupler where two lengths of duct meet: a band over the lid, down the aisle side and under, stopping flush at the
# rack-side wall (no face there: it would lie in the wall's own plane). The same piece closes a run's two ends.
box('DUCT_JOINT', YD, (0, (H + LID + CROWN - .002) / 2, (ZA + OV + .007 + ZR) / 2), (.09, H + LID + CROWN + .010, ZA + OV + .007 - ZR), skip='z')

# the outlet under a riser's bay: a small spout, wide at the duct and narrowing round the fiber, thin sheet seen from
# both sides (the viewer draws this material two-sided). Open above and below. Origin: on the riser, at the duct's
# underside; the duct's rack-side wall is 15 mm to -z of it.
A, MO = 'DUCT_OUTLET', 'Yellow fiber duct outlet'
ring = lambda e, y, z0, z1: [(-e, y, z1), (e, y, z1), (e, y, z0), (-e, y, z0)]
t, b = ring(.045, 0, -.015, .05), ring(.02, -.05, -.015, .022)
for i in range(4): j = (i + 1) % 4; face(A, MO, [b[i], b[j], t[j], t[i]])

# a bracket off the cabinet's roof: a strut post, an arm under the duct, a base plate and a gusset. Same origin as the
# duct. DROP is the duct's underside above the 2.3 m cabinet roof (raceway.y 2.62). The post stands 0.47 m from the
# row's centerline, its base plate wholly on the roof (the cabinet's front is at 0.535).
A, DROP, PZ = 'DUCT_BRACKET', .32, -.26
box(A, GV, (0, -(DROP + .041) / 2, PZ), (.041, DROP - .041, .041), skip='yY')
box(A, GV, (0, -.0205, (PZ - .0205 + .135) / 2), (.041, .041, .135 - (PZ - .0205)))
box(A, GV, (0, -DROP + .003, PZ), (.09, .006, .10), skip='y')
g = [(PZ + .0205, -.041), (PZ + .0205, -.15), (PZ + .13, -.041)]
for sx in (-1, 1): face(A, GV, oriented([(sx * .003, y, z) for z, y in g], (sx, 0, 0)))
face(A, GV, oriented([(-.003, -.15, PZ + .0205), (.003, -.15, PZ + .0205), (.003, -.041, PZ + .13), (-.003, -.041, PZ + .13)], (0, -1, 1)))

# ---- wire basket, 3 m (basket.piece), 0.30 wide and 0.105 high (basket.width, .height). Origin: the center of the wire
# floor. BASKET: seven long floor wires, two rails a side, a U of wire every 0.1 m.
A = 'BASKET'; L, W, H = 3.0, .30, .105
for z in (-.15, -.10, -.05, 0, .05, .10, .15): cyl(A, GV, (-L / 2, 0, z), (L / 2, 0, z), .0025, n=3, caps='')
for s in (-1, 1):
    cyl(A, GV, (-L / 2, .05, s * W / 2), (L / 2, .05, s * W / 2), .0025, n=3, caps='')
    cyl(A, GV, (-L / 2, H, s * W / 2), (L / 2, H, s * W / 2), .003, n=3, caps='')
e = W / 2 + .005
for k in range(30):
    x = -L / 2 + .05 + k * .1
    tube(A, GV, [(x, H, -e), (x, -.005, -e), (x, -.005, e), (x, H, e)], .0025, n=3)
# its trapeze: a strut under the basket and a nut on each rod (the viewer draws the rods to the roof steel)
A = 'BASKET_TRAPEZE'
box(A, GV, (0, -.0285, 0), (.041, .041, .46))
for s in (-1, 1): cyl(A, GV, (0, -.063, s * .2), (0, -.049, s * .2), .011, n=6, caps='a')
# The cords it carries, tied every 0.6 m: copper management cords in the site's blue, and black. A bundle is five cords
# laid side by side and over each other, each wandering a little within it (a smooth tube read as a pipe, and blue pipe is
# supply water on this site). Every cord ends a piece where it began it, so the pieces tile end to end.
A = 'BASKET_BUNDLES'
BUNDLES = (('Cable black', -.105, .034), ('Management blue', -.035, .024), ('Cable black', .035, .034), ('Management blue', .107, .026))
LAY = ((-.62, -.55), (.62, -.55), (0, -.50), (-.34, .42), (.38, .40))        # the five cords' places in a bundle, in its radii (across, up)
rnd = random.Random(23)
for m, z, R in BUNDLES:
    for (u, v) in LAY:
        ph, amp, n = rnd.uniform(0, TAU), R * rnd.uniform(.16, .30), 4
        pts = []
        for i in range(n + 1):
            t = i / n; w = math.sin(TAU * t + ph) - math.sin(ph); q = math.sin(2 * TAU * t + ph) - math.sin(ph)
            pts.append((-L / 2 + L * t, .003 + R * (1 + v * .62) + amp * .4 * q, z + R * u + amp * w))
        tube(A, m, pts, R * .42, n=3)
    for k in range(5): x = -1.2 + .6 * k; cyl(A, 'Cable black', (x - .008, .003 + R, z), (x + .008, .003 + R, z), R * 1.16, n=6, caps='')
# where a run ends: the same cords turn down out of the basket and across to the roof of the cabinet below it, through a
# black grommet there. Origin: the run's end, on the wire floor; the basket goes on toward +x. _A falls toward -z (the
# row, for one that faces +z), _B is its mirror in z. ROOF: the cabinet roofs (2.3 m) under the wire floor (3.12 m).
ROOF = -.82
for A, sz in (('BASKET_DROP_A', 1), ('BASKET_DROP_B', -1)):
    for m, z, R in BUNDLES:
        z *= sz
        for j, (u, v) in enumerate(LAY):
            y, w, e = .003 + R * (1 + v * .62), z + R * u, .012 * (j - 2)
            tube(A, m, [(.0, y, w), (-.05 + e, y + .002, w), (-.105 + e, y - .045, w - .01 * sz), (-.12 + e, -.20 + e, w * .9 - .08 * sz), (-.04 + e, -.44, w * .7 - .30 * sz),
                        (.14 + e * .5, -.64, w * .5 - .50 * sz), (.25 + e * .4, -.735, w * .42 - .60 * sz), (.28 + e * .3, ROOF + .012, w * .4 - .62 * sz)], R * .40, n=4)
    box(A, 'Cable black', (.28, ROOF + .009, -.62 * sz), (.10, .016, .14), skip='y')

# ---- aisle sign: a dark blade across the aisle between two aluminium rails. Origin: the center of the face. The
# lettering is printed on both faces by the viewer (sign.width 0.92, .height 0.30, .thick 0.022).
A = 'AISLE_SIGN'
cbox(A, 'Sign face', (0, 0, 0), (.022, .30, .92), ch=.003)
for s in (-1, 1): box(A, AL, (0, s * .158, 0), (.03, .018, .94))

# ---- the coolant unit's lower doors: a pair of dark leaves with a perforated field and a swing handle each, standing
# on the authored cabinet's white leaves (build-hall-finish.py cdu(): leaves 0.352 wide to z 0.593, their louvres to
# 0.604, the bar handle at x 0.05 to 0.616). Origin: the cabinet's, on the floor under its center; +z is its front.
# The right leaf's handle stands over the cabinet's own, which it encloses. The field carries UVs for the viewer's
# perforation texture: sheet with holes is a picture, not geometry.
A = 'CDU_DOOR'; DG = 'Door graphite'; ZB, ZF, ZP = .5935, .612, .608; Y0, Y1, BAR = .15, 1.30, .028
for sx in (-1, 1):
    x0, x1 = sorted((sx * .0065, sx * .357)); ix0, ix1, iy0, iy1 = x0 + BAR, x1 - BAR, Y0 + BAR, Y1 - BAR
    def fq(a0, a1, b0, b1, z=ZF, m=DG, uv=None): face(A, m, [(a0, b0, z), (a1, b0, z), (a1, b1, z), (a0, b1, z)], uv=uv)
    fq(x0, x1, Y0, iy0); fq(x0, x1, iy1, Y1); fq(x0, ix0, iy0, iy1); fq(ix1, x1, iy0, iy1)
    for xs, out in ((x0, -1), (x1, 1)): face(A, DG, oriented([(xs, Y0, ZB), (xs, Y0, ZF), (xs, Y1, ZF), (xs, Y1, ZB)], (out, 0, 0)))
    for ys, out in ((Y0, -1), (Y1, 1)): face(A, DG, oriented([(x0, ys, ZB), (x1, ys, ZB), (x1, ys, ZF), (x0, ys, ZF)], (0, out, 0)))
    for xs, out in ((ix0, 1), (ix1, -1)): face(A, DG, oriented([(xs, iy0, ZP), (xs, iy0, ZF), (xs, iy1, ZF), (xs, iy1, ZP)], (out, 0, 0)))
    for ys, out in ((iy0, 1), (iy1, -1)): face(A, DG, oriented([(ix0, ys, ZP), (ix1, ys, ZP), (ix1, ys, ZF), (ix0, ys, ZF)], (0, out, 0)))
    fq(ix0, ix1, iy0, iy1, z=ZP, m='Door perforated', uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    hx = sx * .05
    box(A, DG, (hx, 1.10, (ZP + .6195) / 2), (.036, .28, .6195 - ZP), skip='z')
    cbox(A, 'Door hardware', (hx, 1.105, .6265), (.018, .14, .014), ch=.004)
    cyl(A, 'Door hardware', (hx, 1.205, .6195), (hx, 1.205, .6245), .011, n=10, caps='b')
    cyl(A, 'Door hardware', (hx, 1.005, .6195), (hx, 1.005, .6225), .0085, n=10, caps='b')

# ---- service cart: three lipped trays on four posts and casters, a push handle at -x, a laptop open toward it, a tool
# case and two cartons, a coiled fiber lead. Neutral colours; only the lead is the fiber's yellow. Origin: the floor
# under its center.
A = 'AISLE_CART'; CS = 'Cart steel'
for y in (.18, .52, .93):
    box(A, CS, (0, y, 0), (.80, .022, .48))
    for s in (-1, 1):
        box(A, CS, (0, y + .0305, s * .236), (.80, .039, .008), skip='y')
        box(A, CS, (s * .396, y + .0305, 0), (.008, .039, .464), skip='yzZ')
face(A, 'Rubber', [(-.388, .944, .228), (.388, .944, .228), (.388, .944, -.228), (-.388, .944, -.228)])
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * .375, sz * .215
        cyl(A, AL, (x, .12, z), (x, .975, z), .014, n=10, caps='b')
        cyl(A, 'Rubber', (x + .012, .05, z - .014), (x + .012, .05, z + .014), .05, n=16)
        cyl(A, AL, (x + .012, .05, z - .017), (x + .012, .05, z + .017), .018, n=8)
        for t in (-1, 1): box(A, AL, (x + .006, .082, z + t * .021), (.03, .075, .003))
        box(A, AL, (x, .121, z), (.06, .006, .055))
tube(A, AL, [(-.39, .95, .2), (-.46, 1.02, .2), (-.49, 1.04, .19), (-.5, 1.045, .15), (-.5, 1.045, -.15), (-.49, 1.04, -.19), (-.46, 1.02, -.2), (-.39, .95, -.2)], .012, n=8)
cx, cy, cz = .10, .944, .02                                    # the laptop, on the mat
cbox(A, 'Laptop shell', (cx, cy + .007, cz), (.235, .014, .335), ch=.003)
box(A, 'Laptop keys', (cx + .03, cy + .0145, cz), (.10, .003, .29), skip='y')
box(A, 'Laptop keys', (cx - .068, cy + .0145, cz), (.05, .003, .09), skip='y')
T = Matrix.Translation((cx + .1175, cy + .014, cz)) @ Matrix.Rotation(math.radians(-18), 4, 'Z')    # the lid, leaning back
cbox(A, 'Laptop shell', (.0035, .111, 0), (.007, .222, .335), ch=.002, M=T)
face(A, 'Laptop screen', oriented([(-.0005, .012, -.1575), (-.0005, .012, .1575), (-.0005, .21, .1575), (-.0005, .21, -.1575)], (-1, 0, 0)), M=T)
rnd = random.Random(7)
for i in range(14):                                            # a console of text lines, no words
    if i in (4, 10): continue
    z, y = -.145, .197 - i * .0128
    for w in (.02, rnd.uniform(.05, .12), rnd.uniform(.02, .08)):
        face(A, 'Laptop text', oriented([(-.001, y, z), (-.001, y, z + w), (-.001, y + .0045, z + w), (-.001, y + .0045, z)], (-1, 0, 0)), M=T)
        z += w + .012
cbox(A, 'Tool case', (-.02, .531 + .08, -.05), (.40, .16, .20), ch=.008)
box(A, 'Rubber', (-.02, .531 + .16 + .012, -.05), (.18, .024, .03), skip='y')
for sx in (-1, 1): box(A, AL, (-.02 + sx * .12, .531 + .105, -.153), (.04, .035, .006), skip='Z')
box(A, 'Carton', (-.18, .191 + .0275, 0), (.30, .055, .32), skip='y'); box(A, 'Carton', (.20, .191 + .0425, -.02), (.28, .085, .34), skip='y')
for k in range(3):
    R, y = .080 + .006 * k, cy + .004 + .0045 * k
    tube(A, 'Optical fiber jacket', [(-.22 + R * math.cos(TAU * t / 18 + k), y + .001 * math.sin(3 * TAU * t / 18 + k), -.08 + R * math.sin(TAU * t / 18 + k)) for t in range(18)], .0028, n=4, closed=True)

# ---- step ladder: five treads, folded open, climbed from +z. Aluminium, with black feet and cap. Origin: the floor.
A = 'AISLE_LADDER'; Hh, wd = 1.45, .24
def bar(m, a, b, w, d):                                        # a box of section w (across) by d, from a to b
    a, b = Vector(a), Vector(b)
    box(A, m, (0, 0, 0), (w, (b - a).length, d), M=Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Y', 'Z').to_matrix().to_4x4())
front = lambda s, y: Vector((s * (wd - .05 * y / Hh), y, .275 - .295 * y / Hh))
rear = lambda s, y: Vector((s * (wd - .01 - .05 * y / (Hh - .06)), y, -.395 + .345 * y / (Hh - .06)))
for s in (-1, 1):
    bar(AL, front(s, 0), front(s, Hh), .024, .07); bar(AL, rear(s, 0), rear(s, Hh - .06), .020, .045)
    box(A, 'Rubber', (s * wd, .0225, .275), (.036, .045, .09)); box(A, 'Rubber', (s * (wd - .01), .0225, -.395), (.032, .045, .064))
    a, b = front(s, .62), rear(s, .62); cyl(A, AL, (a.x - s * .014, .62, a.z), (b.x - s * .012, .62, b.z), .006, n=6, caps='')
for k in range(5):
    y = .25 + k * .27; f = front(1, y); w = 2 * (f.x - .010)
    box(A, AL, (0, y, f.z), (w, .024, .085))
    for q in range(4): box(A, AL, (0, y + .014, f.z - .03 + q * .02), (w - .02, .004, .006), skip='y')
for k in range(3):
    y = .3 + k * .4; r = rear(1, y); cyl(A, AL, (-r.x, y, r.z), (r.x, y, r.z), .009, n=8, caps='')
cbox(A, 'Rubber', (0, Hh + .01, -.035), (.44, .03, .15), ch=.006)


# ---- write: one empty per asset under the root, one mesh per material under each
def pt(p): return (p[0], -p[2], p[1])     # viewer (x, y up, z) to Blender (x, y, z up); glTF's Y-up export turns it back
root = bpy.data.objects.new('IFX_HALL_AISLE', None); S.collection.objects.link(root)
root['representative'] = True
root['purpose'] = 'Cold-aisle set dressing: strip lamps, fiber duct, wire baskets, aisle signs, coolant unit lower doors, a cart and a ladder. Typical sizes, no one product; no added equipment, ports or services.'
groups = {}
for asset in ORDER:
    g = bpy.data.objects.new(asset, None); S.collection.objects.link(g); g.parent = root; groups[asset] = g
total = {}
for (asset, m), P in PARTS.items():
    me = bpy.data.meshes.new(f'{asset} {m}'); me.from_pydata([pt(v) for v in P['v']], [], P['f']); me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if P['has_uv']:
        uv = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            for li in poly.loop_indices: uv.data[li].uv = P['uv'][me.loops[li].vertex_index]
    me.materials.append(MATS[m])
    o = bpy.data.objects.new(f'{asset} {m}', me); S.collection.objects.link(o); o.parent = groups[asset]
    tris = sum(len(p.vertices) - 2 for p in me.polygons); total[asset] = total.get(asset, 0) + tris
for asset in ORDER: print('KIT', asset, total[asset], 'triangles,', sum(1 for k in PARTS if k[0] == asset), 'materials')
bpy.context.preferences.filepaths.save_version = 0     # no hall-aisle.blend1 beside it
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'hall-aisle.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT / 'public/models/hall-aisle.glb'), export_format='GLB', export_yup=True, export_extras=True)
print('HALL_AISLE_DONE')
