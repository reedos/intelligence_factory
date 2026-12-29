"""What the pieces of gb-tray-kit.py share: the looks, the layout numbers, a few shapes and the tray front's jacks and bow handles."""
import json, math, pathlib, sys
import numpy as np
import hw_solids as hw
from hw_solids import FITB, GASK, SCB, SCS, bare, box, cbox, disc, lathe, pick, plate, rect, round_poly, screw, solid, spline, tube

HERE = pathlib.Path(__file__).resolve().parent
hw.CFG['hd'] = HD = 'hd' in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else False
N = json.loads((HERE / 'kits/gb-tray/native.json').read_text(encoding='utf-8'))
pi, sin, cos, rad = math.pi, math.sin, math.cos, math.radians

# Names the Vera Rubin tray also uses keep its look (kits/rubin-tray), so one metal is one metal across the site.
LOOKS = {k: (tuple(v['base_color_linear']), v['metallic'], v['roughness'], v['finish'], v['what'])
         for k, v in json.loads((HERE / 'kits/rubin-tray/kit-web.json').read_text(encoding='utf-8'))['looks'].items()}
LOOKS.update({
    'Tray bronze': ((.315, .257, .176), .92, .38, 'Brushed', 'GB200/GB300 fronts, handles and end posts: brushed bronze-champagne metal'),
    'Tray bronze carrier': ((.335, .274, .190), .92, .34, 'Brushed', 'the eight E1.S carriers, a touch lighter'),
    'Tray bronze shade': ((.180, .146, .100), .92, .42, 'Brushed', 'the turned-under lower lips of the carriers'),
    'Tray sheet steel': ((.50, .505, .515), 1.0, .42, 'Brushed', 'covers, brackets and folded sheet, zinc-plated'),
    'Tray pan gray': ((.40, .405, .415), .85, .46, 'Blast', 'the switch trays\' large gray pans and manifold beds'),
    'Tray switch pan': ((.17, .175, .185), .78, .50, 'Blast', 'Vera Rubin switch tray satin gunmetal chassis pan and front cover'),
    'Tray switch spreader': ((.28, .285, .295), .85, .45, 'Brushed', 'Vera Rubin switch tray satin brushed heat spreader and manifold'),
    'Tray hose gray': ((.60, .605, .60), .0, .46, 'Grain', 'light gray coolant hoses'),
    'Tray flat cable gray': ((.33, .345, .37), .0, .52, 'none', 'the flat cables of the switch trays: a shade under the hoses'),
    'Tray power orange': ((.86, .155, .060), .0, .44, 'Grain', 'the orange-red power cables'),
    'Tray cable black': ((.0115, .0117, .0122), .0, .50, 'Grain', 'black cable jackets'),
    'Tray collar yellow': ((.78, .70, .20), .0, .42, 'none', 'the yellow collars on the couplers'),
    'Tray board green': ((.045, .150, .070), .06, .48, 'none', 'small boards and the switch boards, green solder mask'),
    'Tray card green': ((.0095, .056, .030), .05, .44, 'none', 'the small cards that stand on edge: the main boards\' green'),
    'Tray card trace': ((.022, .118, .062), .10, .36, 'none', 'traces under the small cards\' solder mask, a shade lighter'),
    'Tray card print': ((.60, .63, .58), .0, .55, 'none', 'printed outlines on the small cards'),
    'Tray board mask black': ((.0085, .0095, .0092), .08, .46, 'none', 'black solder mask'),
    'Tray copper pipe': ((.86, .42, .235), 1.0, .30, 'Brushed', 'bare copper pipe and cold plates of the switch trays'),
    'Tray copper dark': ((.60, .25, .115), 1.0, .36, 'Brushed', 'the recessed middle of the GB300 switch blocks'),
    'Tray coupling red': ((.60, .035, .025), .0, .36, 'none', 'warm-side coupling rings of the switch trays'),
    'Tray coupling blue': ((.040, .110, .56), .0, .36, 'none', 'cold-side coupling rings of the switch trays'),
    'Tray heat sink aluminum': ((.72, .73, .735), 1.0, .38, 'Blast', 'finned converters and heat sinks'),
    'Tray rail steel': ((.125, .128, .134), .55, .52, 'Brushed', 'the recessed channel of the slide rail in the side of a closed tray'),
    'Tray side steel': ((.235, .240, .250), .55, .52, 'Brushed', 'the folded side of a closed tray, a shade under the walls of the pulled trays'),
    'Tray gasket cream': ((.62, .50, .36), .0, .62, 'none', 'the foam strips along the GB200 switch tray\'s front board'),
})
BR, BRC, BRS, STEEL, PAN, SWPAN, SWSP, HOSE, ORANGE, CABLE, YEL, GREEN, PCBK, CUP, CUD, RED, BLUE, FIN, CREAM, RAILS, SIDE = (
    'Tray bronze', 'Tray bronze carrier', 'Tray bronze shade', 'Tray sheet steel', 'Tray pan gray', 'Tray switch pan', 'Tray switch spreader', 'Tray hose gray', 'Tray power orange', 'Tray cable black', 'Tray collar yellow',
    'Tray board green', 'Tray board mask black', 'Tray copper pipe', 'Tray copper dark', 'Tray coupling red', 'Tray coupling blue', 'Tray heat sink aluminum', 'Tray gasket cream', 'Tray rail steel', 'Tray side steel')
CHAMP, BLK, DEEP, PLATE, BHOSE, WALL, WHITE, SILV, CAGES = ('Tray champagne', 'Tray cover black', 'Tray cover black deep', 'Tray plate black', 'Tray hose black', 'Tray wall steel', 'Tray frame white',
                                                            'Tray coupler silver', 'Tray cage steel')
CHIP, IND, TAN, CU, SFING, POLY, WHT, LINK, AMBER, PALE = ('Tray chip black', 'Tray inductor', 'Tray passive tan', 'Tray busbar copper', 'Tray contact silver', 'Tray connector polymer',
                                                          'Tray connector white', 'Tray link light', 'Tray port light amber', 'Tray button pale')
EMISSIVE = {LINK: ((.35, .9, .35), .3), AMBER: ((.9, .32, .24), .2)}
MASK, CARD, TRACE, SILK = 'Tray solder mask', 'Tray card green', 'Tray card trace', 'Tray card print'
FLAT = 'Tray flat cable gray'
piece = {'name': ''}


def A(group, part):
    hw.at(f'{piece["name"]}:{group}', part)


def sbox(s, x0, x1, y0, y1, z0, z1, mat, **k):
    """a box given for the right-hand side, mirrored with s = -1"""
    box(*sorted((s * x0, s * x1)), y0, y1, z0, z1, mat, **k)


def ccy(a, b):
    return min(a, b), max(a, b)


def sweep(poly, r, mat, n=None, step=None):
    """a round hose or cable along a dense line, evenly resampled, ends capped"""
    n = n or pick(10, 20)
    P = np.array(poly, float)
    P = P[np.r_[True, np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-6]]
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    m = max(2, int(math.ceil(d[-1] / (step or pick(.075, .04)))))
    s = np.linspace(0, d[-1], m + 1)
    P = np.stack([np.interp(s, d, P[:, k]) for k in range(3)], -1)
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    up = np.array([0, 1, 0.]) if abs(T[0][1]) < .9 else np.array([1, 0, 0.])
    V, F = [], []
    for p, t in zip(P, T):
        q = np.cross(t, up); q /= np.linalg.norm(q); up = np.cross(q, t)
        V += [p + r * (cos(2 * pi * k / n) * q + sin(2 * pi * k / n) * up) for k in range(n)]
    for i in range(m):
        for k in range(n):
            j = (k + 1) % n
            a, b, c, e = i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k
            F += [(a, b, c), (a, c, e)]
    V += [P[0], P[-1]]; e = len(V) - 2
    for k in range(n):
        j = (k + 1) % n
        F += [(e, j, k), (e + 1, m * n + k, m * n + j)]
    solid(V, F, mat)


def turned(x, y, z, profile, mat, axis, s=1, n=None):
    """a turned part, its profile [(radius, distance)] running from (x, y, z) along `axis`, the way of s"""
    lathe([(r, s * h) for r, h in profile], mat, (x, y, z), axis, n or pick(16, 36))


def ending(p, d, profile, mat, n=None):
    """a turned part, its profile [(radius, distance)] running from p the way of d (any direction): what ends a hose, a pipe or a lead"""
    n = n or pick(14, 28)
    d = np.array(d, float); d /= np.linalg.norm(d)
    a = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); a /= np.linalg.norm(a); b = np.cross(d, a)
    prof = ([] if profile[0][0] <= 0 else [(0, profile[0][1])]) + list(profile) + ([] if profile[-1][0] <= 0 else [(0, profile[-1][1])])
    V, idx, F = [], [], []
    for r, h in prof:
        m = 1 if r <= 0 else n
        idx.append([len(V) + (k if m > 1 else 0) for k in range(n)])
        V += [np.array(p, float) + d * h + r * (cos(2 * pi * k / n) * a + sin(2 * pi * k / n) * b) for k in range(m)]
    for x, y in zip(idx, idx[1:]):
        for k in range(n):
            j = (k + 1) % n
            F += ([(x[k], x[j], y[k])] if x[k] != x[j] else []) + ([(x[j], y[j], y[k])] if y[k] != y[j] else [])
    solid(V, F, mat)


def flat(quads, y, mat, axis='y', s=1):
    """thin printed or plated marks lying on a face: quads [(4 points across `axis`)] at height y, facing the way of s"""
    V, F = [], []
    for q in quads:
        q = np.array(q, float); area = sum(q[k][0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * q[k][1] for k in range(4))
        k = len(V)
        V += [(u, y, w) if axis == 'y' else (y, w, u) for u, w in q]
        up = (area < 0) if axis == 'y' else (area < 0)
        F += [(k, k + 1, k + 2), (k, k + 2, k + 3)] if up == (s > 0) else [(k, k + 2, k + 1), (k, k + 3, k + 2)]
    solid(V, F, mat, closed=False)


def bar(a, b, w):
    """a stroke from a to b in a plane, as one quad"""
    a, b = np.array(a, float), np.array(b, float); d = b - a; d = d / max(np.linalg.norm(d), 1e-9) * w / 2; q = np.array([-d[1], d[0]])
    return [a - d + q, b + d + q, b + d - q, a - d - q]


def wire(path, r, mat, bend=.12, n=None):
    tube(path, r, mat, bend, n or pick(8, 16), pick(4, 9))


# ---------------------------------------------------------------------------------------------------------- the fronts
PZ, FZ = 3.832, 3.862                                                    # the perforated panel's face, its folded frame's
RJ = [(-.0525, -.0395), (.0525, -.0395), (.0525, .009), (.031, .009), (.031, .030), (.019, .030), (.019, .046), (-.019, .046), (-.019, .030), (-.031, .030), (-.031, .009), (-.0525, .009)]


def jack_inside(x, y, z1):
    """what is seen inside an RJ45 opening: dark walls and the eight contacts"""
    plate(rect(x - .054, x + .054, y - .041, y + .048), [[(x + a * .95, y + b * .95) for a, b in RJ]], z1 - .22, z1 - .028, GASK, 'z', 0)
    for k in range(8):
        px = x - .0350 + k * .0092
        plate([(px, y - .0385), (px + .0042, y - .0385), (px + .0105, y - .012), (px + .0063, y - .012)], [], z1 - .08, z1 - .036, SFING, 'z', 0)


def rj45(x, y, w=.180, h=.118, shell=SILV, left=LINK, z1=None):
    z1 = z1 or PZ + .014
    plate(rect(x - w / 2, x + w / 2, y - h / 2, y + h / 2, .004, 1), [[(x + a, y + b) for a, b in RJ]], z1 - .23, z1, shell, 'z', .003, n=1)
    bare(x, y, z1 - .236, w * .92, h * .92, .03, POLY)
    jack_inside(x, y, z1)
    for a, m in ((-.0665, left), (.0665, LINK)):
        plate(rect(x + a - .0065, x + a + .0065, y + .014, y + .042), [], z1 - .004, z1 + .0022, m, 'z', 0)


def cage(x, y, w, h, wall, z0, z1, mat=CAGES, plug=True):
    """an open network cage: folded sheet, a dark inside, the connector at its end"""
    plate(rect(x - w / 2 - wall, x + w / 2 + wall, y - h / 2 - wall, y + h / 2 + wall, .004, 1), [rect(x - w / 2, x + w / 2, y - h / 2, y + h / 2)], z0, z1, mat, 'z', .002, n=1)
    plate(rect(x - w / 2 + .0005, x + w / 2 - .0005, y - h / 2 + .0005, y + h / 2 - .0005), [rect(x - w / 2 + .004, x + w / 2 - .004, y - h / 2 + .004, y + h / 2 - .004)], z0 + .02, z1 - .025, GASK, 'z', 0)
    cbox(x, y, z0 + .06, w - .002, h - .002, .12, POLY, b=.002)
    if plug:
        bare(x, y - h * .10, (z0 + z1) / 2, w * .80, .010, z1 - z0 - .14, PLATE)
        bare(x, y - h * .10 + .0062, z1 - .10, w * .70, .0024, .05, 'Tray module shell')


def m2(L, s, z):
    return [(s * x, q + z) for x, q in L]


def post_arc(a, b, n):
    return [(2.295 + .112 * cos(t), 4.050 + .112 * sin(t)) for t in np.linspace(rad(a), rad(b), n)]


def handles(mat=BR, shade=BRS, z=0.0, ears=None, post=True):
    """two flat bow handles that meet in the middle, a rounded end post at each side, and (ears: a look) the rack latch outside it.
    z moves the whole front along the tray (0: the GB compute tray's)"""
    A('front', 'end posts')
    for s in (-1, 1):
        body = [(2.206, 3.800), (2.242, 3.800), (2.242, 3.930)] + post_arc(-55, 205, pick(14, 40)) + [(2.190, 3.960), (2.206, 3.940)]
        plate(m2(body, s, z), [], .0435, .436, mat, 'y', .010, n=pick(2, 4))
        curl = [(2.262, 3.990), (2.310, 3.944), (2.372, 3.914)] + [(2.424 + .038 * cos(t), 3.938 + .038 * sin(t)) for t in np.linspace(rad(-150), rad(140), pick(7, 20))] + [(2.372, 3.950), (2.318, 3.986)]
        plate(m2(curl, s, z), [], .0435, .436, mat, 'y', .006, n=pick(1, 3))                                         # the finger grip that curls back from it
        plate(rect(3.26 + z, 3.86 + z, .045, .415, .015), [], *ccy(s * 2.2065, s * 2.2420), mat, 'x', .005)          # the arm along the wall
        for q, y in ((3.36, .11), (3.36, .33), (3.62, .22)):
            screw(s * 2.242, y, q + z, .024, .010, SCS, 'x', s)
        sbox(s, 2.186, 2.204, .050, .420, 3.795 + z, 3.880 + z, GASK, b=.002)
        for y0, y1 in ((.050, .138), (.336, .424)):
            lathe([(.0165, y0), (.0165, y1)], mat, (s * 2.2020, 0, 3.915 + z), 'y', pick(12, 28))
            sbox(s, 2.196, 2.236, y0, y1, 3.845 + z, 3.915 + z, mat, b=.003)
        if ears:
            A('front', 'rack latches')
            e = [(2.2425, 3.690), (2.450, 3.690), (2.528, 3.800), (2.528, 4.080), (2.500, 4.080), (2.440, 4.030), (2.472, 3.975), (2.480, 3.930), (2.440, 3.885), (2.370, 3.890), (2.2425, 3.905)]
            plate(m2(round_poly(e, .012, pick(1, 3)), s, z), [], -.012, .4375, ears, 'y', .006, n=1)
            sbox(s, pick(2.243, 2.2445), 2.390, .14, .32, 3.600 + z, 3.695 + z, SILV, r=.01, b=.006)
            A('front', 'end posts')
    A('front', 'bow handles')
    for s in (-1, 1):
        bow = spline([(2.215, 4.085), (2.15, 4.060), (2.02, 4.050), (1.85, 4.058), (1.65, 4.084), (1.36, 4.156), (1.13, 4.2095), (.90, 4.2365), (.68, 4.240)], pick(3, 10))
        foot = post_arc(-55, 100, pick(12, 36))
        o = [(.0135, 3.802), (2.242, 3.802), (2.242, 3.930)] + foot + bow + round_poly([(.68, 4.240), (.0135, 4.240), (.0135, 4.00)], [0, .045, 0])[1:-1]
        far = spline([(1.325, 4.000), (1.285, 4.046), (1.200, 4.078), (1.00, 4.122), (.76, 4.146), (.55, 4.152), (.33, 4.152)], pick(3, 8))
        h = round_poly([(.255, 3.930), (1.26, 3.930), (1.330, 3.955), (1.325, 4.000)], [0, .04, .03, 0])[:-1] + far + round_poly([(.33, 4.152), (.250, 4.152), (.235, 4.110), (.165, 4.075), (.165, 3.970), (.205, 3.932), (.255, 3.930)], [0, .02, .03, .05, .05, .03, 0])[1:-1]
        plate(m2(o, s, z), [m2(h, s, z)], .0, .0425, mat, 'y', .011, n=pick(2, 5))
    cbox(0, .024, 3.895 + z, .0262, .030, .16, SILV, b=.004)
