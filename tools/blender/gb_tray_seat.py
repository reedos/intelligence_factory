"""The closed trays as a rack shows them, for gb-tray-kit.py: the compute trays' and switch trays' fronts in few triangles (they are drawn at 25 rows
of one rack), a closed tray's right-hand side (the rack's open side), and the steel lid seen where the tray above it is pulled out. Same places
as gb_tray_compute.py and gb_tray_switch.py; what lies behind a face is left out. A square of the perforation is one dark patch half a
millimetre ahead of the panel. tools/rack-trays.mjs puts them in the rack's files. Unreal draws the hd trays' own fronts instead: seat-* is web only."""
from gb_tray_common import *
from hw_solids import inset, put

GAP = .0055                                                    # how far a painted patch stands off its face (0.55 mm: no flicker at the rack's distance)


def patch(L, z, mat):
    """a flat patch facing the front: outline [(x, y)], counterclockwise and convex"""
    q = np.array([(x, y, z) for x, y in L], float)
    if (q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum() < 0:
        q = q[::-1]
    P = np.array([(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)])
    put(P, np.tile((0, 0, 1.), (len(P), 3, 1)), mat)


def spot(x, y, w, h, z, mat):
    patch(rect(x - w / 2, x + w / 2, y - h / 2, y + h / 2), z, mat)


def shell(L, y0, y1, mat, axis='y', caps=(True, True), smooth=False):
    """a plain extrusion of an outline without bevels; caps: its two ends"""
    plate(L, [], y0, y1, mat, axis, 0)


def mouth(x, y, w, h, wall, z0, z1, mat, inside=GASK):
    """an open cage: its rim, its walls and a dark back"""
    a, b, c, d = x - w / 2, x + w / 2, y - h / 2, y + h / 2
    plate(rect(a - wall, b + wall, c - wall, d + wall), [rect(a, b, c, d)], z0, z1, mat, 'z', 0)
    spot(x, y, w, h, z1 - .006, inside)


def posts_and_handles(mat, z=0.0):
    A('front', 'end posts')
    for s in (-1, 1):
        body = [(2.206, 3.800), (2.242, 3.800), (2.242, 3.930)] + post_arc(-55, 205, 12) + [(2.190, 3.960), (2.206, 3.940)]
        plate(m2(body, s, z), [], .0435, .436, mat, 'y', .010, n=1)
        curl = [(2.262, 3.990), (2.310, 3.944), (2.372, 3.914)] + [(2.424 + .038 * cos(t), 3.938 + .038 * sin(t)) for t in np.linspace(rad(-150), rad(140), 5)] + [(2.372, 3.950), (2.318, 3.986)]
        plate(m2(curl, s, z), [], .0435, .436, mat, 'y', 0)
    A('front', 'bow handles')
    for s in (-1, 1):
        bow = spline([(2.215, 4.085), (2.15, 4.060), (2.02, 4.050), (1.65, 4.084), (1.13, 4.2095), (.90, 4.2365), (.68, 4.240)], 4)
        o = [(.0135, 3.802), (2.242, 3.802), (2.242, 3.930)] + post_arc(-55, 100, 9) + bow + [(.0135, 4.240)]
        far = spline([(1.325, 4.000), (1.200, 4.078), (.76, 4.146), (.33, 4.152)], 4)
        h = [(.215, 3.930), (1.26, 3.930), (1.325, 3.955)] + list(far)[1:] + [(.240, 4.150), (.165, 4.07), (.165, 3.970)]
        plate(m2(o, s, z), [m2(h, s, z)], .0, .0425, mat, 'y', 0)


def panel(x0, x1, mat, z=0.0, top=True):
    """one bay's folded face: the panel, its rim along the top and both sides"""
    bare((x0 + x1) / 2, .2365, PZ - .04 + z, x1 - x0, .389, .08, mat)
    t = .024
    for x in (x0 + t / 2, x1 - t / 2):
        bare(x, .2365, (PZ + FZ) / 2 - .02 + z, t, .389, FZ - PZ + .04, mat)
    bare((x0 + x1) / 2, .4195, (PZ + FZ) / 2 - .02 + z, x1 - x0, .023, FZ - PZ + .04, mat)


def rj(x, y, z, shell_=SILV, w=.180, h=.118, light=True):
    bare(x, y, z - .02, w, h, .068, shell_)
    patch([(x + a, y + b) for a, b in ((-.0525, -.0395), (.0525, -.0395), (.0525, .009), (.031, .030), (.019, .046), (-.019, .046), (-.031, .030), (-.0525, .009))], z + .0145, GASK)
    if light:
        spot(x - .066, y + .036, .016, .014, z + .0150, LINK)


def compute(acc):
    F = N['NVL_FRONT'][acc]
    cx, cy, sx, sy = F['cageX'], F['cageY'], F['storageX'], F['storageY']
    A('front', 'bay faces')
    for x0, x1 in ((-2.190, -.8485), (-.8265, .8365), (.8515, 2.190)):
        panel(x0, x1, BR)
    bm = next(m for m in F['mgmt'] if m['role'] == 'tray BMC')
    jacks = [(m['x'], m['y']) for m in F['mgmt'] if m is not bm] + [(F['inband']['x'], F['inband']['y'])]
    keep = [(x - .1335, x + .1335, cy - .0770, cy + .0770) for x in cx] + [(x - .1035, x + .1035, sy - .0535, sy + .0535) for x in sx] + [(x - .0915, x + .0915, y - .0600, y + .0600) for x, y in jacks]
    screws = [q for s in (0, 1) if any(d * (2 * s - 1) > 0 for d in F['dpuX']) for q in ((-1.705 + 3.031 * s, .297), (-1.634 + 3.031 * s, .297))]
    A('front', 'perforation')
    for s in (0, 1):
        fx0, fx1 = ((-2.169, -.8695), (.8725, 2.169))[s]
        for r, y in enumerate((.3930, .3535, .3130, .2730, .2330, .1935, .1500, .1110, .0690)):
            for k in range(33):
                x = -2.096 + 3.0327 * s + k * .0403
                if x > fx1 - .03 or x < fx0 + .03 or any(a - .0195 < x < b + .0195 and c - .0195 < y < d + .0195 for a, b, c, d in keep) or any(math.hypot(x - a, y - b) < .040 for a, b in screws):
                    continue
                if r == 8 and not (x > -.95 if s == 0 else x > 1.80):
                    continue
                spot(x, y, .031, .029, PZ + GAP, GASK)
    A('front', 'network cages')
    for x in cx:                                                # a cage with its module seated: the nose stands ahead of the face
        plate(rect(x - .1258, x + .1258, cy - .076, cy + .076), [], PZ - .03, PZ + .012, CAGES, 'z', 0)
        bare(x, cy, (PZ + 3.956) / 2, .2258, .130, 3.956 - PZ, 'Tray module shell')
        spot(x, cy, .150, .080, 3.956 + .004, GASK)
        for q in (x - .188, x + .172):
            spot(q, .056, .015, .015, PZ + GAP, 'Tray board edge')
    for x in sx:
        mouth(x, sy, .185, .085, .0085, PZ - .10, PZ + .012, CAGES)
    for x, y in jacks:
        rj(x, y, PZ)
    for a, b in screws:
        spot(a, b, .036, .036, PZ + GAP, SILV)
    A('front', 'drive carriers')
    z = PZ + .016
    spot(sum(F['drives']['x'][::7]) / 2 - .0005, .2195, 1.252, .353, PZ + .002, GASK)
    for x in F['drives']['x']:
        a, b = x - .0745, x + .0255
        for y0, y1, m in ((.3135, .392, BRC), (.0800, .3105, BRC)):
            bare((a + b) / 2, (y0 + y1) / 2, z - .009, b - a, y1 - y0, .018, m)
        plate([(z - .018, .046), (z - .018, .0795), (z - .001, .0795)], [], a, b, BRS, 'x', 0)
        bare(x + .05125, .213, PZ + .003, .0445, .334, .010, BRC)
        for k in range(7):
            spot(x + .050, .0827 + k * .0432, .027, .0325, PZ + .008 + .004, GASK)
    A('front', 'console ports')
    jx, mx = bm['x'], .737
    bare(jx, .186, PZ - .01, .168, .212, .044, SILV)
    ry, uy = bm['y'], F['console']['usbY'] - .038
    patch([(jx + a, ry + b) for a, b in ((-.0525, -.0395), (.0525, -.0395), (.0525, .009), (.031, .030), (.019, .046), (-.019, .046), (-.031, .030), (-.0525, .009))], PZ + .0145, GASK)
    spot(jx, uy, .125, .045, PZ + .0145, GASK)
    for a, m in ((-.066, AMBER), (.066, LINK)):
        spot(jx + a, ry + .029, .016, .016, PZ + .0150, m)
    for y, h, w in ((.283, .026, .081), (.111, .054, .091)):
        bare(mx, y, PZ, w, h, .016, SILV); spot(mx, y, w * .78, h * .60, PZ + .0105, GASK)
    for x in (.538, .637, .737):
        spot(x, .345, .036, .036, PZ + GAP, PALE)
    bare(F['console']['pullX'] + .010, .188, PZ + .03, .025, .216, .08, BLK)
    A('front', 'bay seams')
    for x in (-.8375, .8440):
        bare(x, .236, PZ - .02, .021, .385, .05, GASK)
    posts_and_handles(BR)


def switch(mat, z):
    A('front', 'face')
    panel(-2.190, 2.190, mat, z)
    A('front', 'face ports')
    for k in range(4):
        rj(-1.905 + k * .205, .155, PZ - .002 + z, 'Tray connector shell', .166, .116)
    for x in (-1.85, -1.67):
        bare(x, .315, PZ + z, .098, .058, .012, SILV); spot(x, .315, .074, .035, PZ + z + .010, GASK)
    for y in (.30, .16):
        spot(-.98, y, .08, .09, PZ + z + GAP, GASK)
    for x in (-.885, -.855):
        spot(x, .30, .018, .018, PZ + z + GAP, LINK)
    spot(-.8, .225, .010, .340, PZ + z + GAP, GASK)
    posts_and_handles(mat, z)


def side(zb, zf, wall, rail=None, vents=0, h=.424, high=1):
    """a closed tray's wall on the rack's open side, drawn with its outer face at x 2.206: the folded sheet and the lid's lip over it, screws, slots, and
    the slide rail it runs in. Shelves have no rail."""
    x = 2.206
    A('base', 'folded wall')
    bare(x - .02, h / 2 + .003, (zb + zf) / 2, .04, h - .010, zf - zb, wall)
    bare(x - .05475, h + .003, (zb + zf) / 2, .1095, .010, zf - zb, wall)                       # the lid, folded over the wall's edge, flush with it: a lip of half a millimetre broke up into dashes from the aisle
    A('base', 'wall screws and slots')
    q = lambda y, z, w, k, m, off=GAP: put(np.array([[(x + off, y - k / 2, z + w / 2), (x + off, y - k / 2, z - w / 2), (x + off, y + k / 2, z - w / 2)], [(x + off, y - k / 2, z + w / 2), (x + off, y + k / 2, z - w / 2), (x + off, y + k / 2, z + w / 2)]]), np.tile((1., 0, 0), (2, 3, 1)), m)
    for i, z in enumerate(np.linspace(zb + .40, zf - .50, 8)):
        lathe([(.030, x - .001), (.030, x + .010), (.020, x + .014)], SCS, (0, h * .84 if rail else h / 2, z), 'x', 6)
        if rail and i % 2:
            q(.050, z - .24, .16, .024, GASK)
        for k in range(vents):
            for j in range(3):
                q(h * (.30 + .20 * j), z + .16 + k * .07, .030, h * .13, GASK)
    if rail:
        A('base', 'slide rail')
        r0, r1 = zb + .22, zf - .50
        for y0, y1 in ((.082, .104), (.292, .314)):                                                  # the two flanges of the channel
            bare(x + .0235, (y0 + y1) / 2, (r0 + r1) / 2, .051, y1 - y0, r1 - r0, SIDE)
        bare(x + .006, .198, (r0 + r1) / 2, .014, .190, r1 - r0, rail)
        zc = r0 + (r1 - r0) * .30                                                                     # the inner slide in the rear part, with its latch
        bare(x + .017, .198, zc, .012, .120, (r1 - r0) * .52, SIDE)
        q(.198, zc + .10, .40, .040, GASK, .0285)
        q(.198, zc + 1.30, .16, .030, GASK, .0285)
        for z in (zc - 1.5, zc + .55, r1 - 1.7, r1 - .7):
            d = .023 if z < zc + (r1 - r0) * .26 else .013
            lathe([(.026, x + d - .001), (.026, x + d + .008), (.016, x + d + .012)], SCS, (0, .198, z), 'x', 6)


def lid(zb, zf):
    A('base', 'lid')
    box(-2.17, 2.150, .4245, .4315, zb, zf, STEEL, b=0)
    for z in (zf - .35, zf - .75):
        for x in (-1.9, -1.1, -.35, .35, 1.1, 1.9):
            lathe([(.026, .431), (.026, .437), (.018, .439)], SCS, (x, 0, z), 'y', 6)


PIECES = {
    'seat-gb200': lambda: compute('gb200'), 'seat-gb300': lambda: compute('gb300'), 'seat-switch-gb': lambda: switch(BR, 0), 'seat-switch-rubin': lambda: switch(CHAMP, .54),
    'side-gb': lambda: side(-3.80, 3.72, SIDE, RAILS), 'side-rubin': lambda: side(-4.30, 4.30, SIDE, RAILS), 'side-switch-rubin': lambda: side(-3.70, 4.26, SIDE, RAILS),
    'side-shelf': lambda: side(-3.55, 3.70, BLK, vents=2), 'side-shelf-rubin': lambda: side(-5.25, 3.70, BLK, vents=2, h=1.306), 'side-mgmt': lambda: side(-1.20, 3.70, PAN), 'lid-gb': lambda: lid(-3.80, 3.77), 'lid-rubin': lambda: lid(-3.70, 4.30),
}
if HD:                                                          # Unreal's fronts are the hd compute and switch trays' own
    PIECES = {k: v for k, v in PIECES.items() if not k.startswith('seat-')}
