"""The GB200 and GB300 compute tray's new hardware, for gb-tray-kit.py: chassis, rear frame, power, manifold, fans' tops, I/O modules, drive
bay, cover, front, and the cooling layer that lifts. Places come from kits/gb-tray/native.json, shapes from NVIDIA's compute tray figures."""
from gb_tray_common import *
from hw_solids import ccw, inset, hole

ZB = -3.83
FLOOR = .03
LANES = (-.084, -.028, .028, .084)                                      # the four 48 V cables, two orange and two black, side by side


def chassis():
    A('base', 'pan')
    box(-2.188, 2.188, .0015, FLOOR, ZB + .002, 3.783, STEEL, b=.004)
    for s in (-1, 1):
        A('base', f'side wall {"left" if s < 0 else "right"}')
        slots = [rect(z - .10, z + .10, .378, .398, .010) for z in (-2.9, -2.1, -.9, .7, 1.9)] if HD else []
        plate(rect(ZB, 3.785, 0, .436), slots, *ccy(s * 2.186, s * 2.206), WALL, 'x', .003, n=1)
        sbox(s, 2.128, 2.188, .4215, .4335, ZB + .32, 2.735, WALL, b=.003)
        face = s * 2.206
        for z in (-3.3, -2.0, -.6, .6, 1.8, 3.0):
            turned(face - s * .001, .22, z, [(.042, 0), (.042, .008), (.028, .015)], WALL, 'x', s, pick(26, 36))
        for z in (-2.7, .05, 2.45):
            turned(face - s * .001, .27, z, [(.034, 0), (.034, .006), (.022, .010), (.022, .034), (.036, .038), (.036, .050), (.030, .054)], SILV, 'x', s, pick(28, 36))
        for k, z in enumerate((-3.5, -2.4, -1.6, -.95, .4, 1.15, 1.72, 2.8)):
            y, half = (.392, .060) if k % 2 == 0 else (.062, .045)
            plate(rect(z - half, z + half, y - .011, y + .011, .010, 2), [], *ccy(face - s * .004, face + s * .0015), GASK, 'x', 0)


def rear():
    """the folded steel bar over the NVLink connectors, the corner housings of the two water couplers, the busbar clip's cover"""
    for s in (-1, 1):
        A('base', 'rear frame')
        m = lambda L: [(s * x, z) for x, z in L]
        arc = [(1.06 + .15 * cos(t), -3.625 - .15 * sin(t)) for t in np.linspace(0, pi, pick(9, 22))]
        plate(m([(.21, ZB), (1.825, ZB), (1.825, -3.625)] + arc + [(.21, -3.625)]), [], .388, .402, STEEL, 'y', .003, n=1)
        sbox(s, .21, 1.825, .312, .401, ZB - .012, ZB + .004, STEEL, b=.002)
        for x0, x1 in ((.21, .90), (1.215, 1.825)):                                                    # the front lip, folded down
            sbox(s, x0, x1, .345, .3905, -3.637, -3.622, STEEL, b=.002)
        for x in (.222, 1.80):
            sbox(s, x - .012, x + .020, FLOOR - .004, .390, -3.80, -3.66, STEEL, b=.003)
        for x in (.62, 1.36, 1.68):
            lathe([(.030, .400), (.030, .409), (.026, .412)], SCS, (s * x, 0, -3.72), 'y', 6)
        for x, w in ((.44, .05), (1.50, .055)):
            sbox(s, x - w, x + w, .4005, .4035, -3.76, -3.70, GASK, b=0)
        A('base', f'water coupler housing {"cold" if s < 0 else "warm"}')
        x = s * 1.997                                                                                  # as the figure has it: outboard of the GPU covers, which lift past it
        box(x - .155, x + .155, .040, .404, -3.835, -3.545, STEEL, r=.01, b=.008)
        box(x - .140, x + .140, .4025, .4095, -3.80, -3.58, STEEL, r=.02, b=.003)
        for dx, dz in ((-.11, -3.77), (.11, -3.77), (.11, -3.61)):
            screw(x + dx, .409, dz, .020, .008, SCS)
        box(*ccy(s * 1.866, s * 2.148), .090, .400, -3.53, -3.165, WHITE, r=.035, b=.016)
        box(x - .10, x + .10, FLOOR - .002, .092, -3.50, -3.20, STEEL, b=.003)
    A('base', 'busbar clip cover')
    box(-.262, .262, .300, .316, -3.80, -3.475, STEEL, r=.012, b=.004)
    for s in (-1, 1):
        sbox(s, .250, .264, FLOOR - .002, .312, -3.80, -3.52, STEEL, b=.003)
        for z in (-3.75, -3.68):
            screw(s * .19, .316, z, .018, .007, SCS)
    box(-.18, .18, .315, .323, -3.71, -3.52, STEEL, r=.02, b=.004)
    A('base', 'power cable bridge')
    box(-.134, .134, .262, .285, -3.44, -3.30, WHITE, r=.012, b=.006)                                 # between the two inner covers, which lift past it
    for s in (-1, 1):
        sbox(s, .1145, .133, FLOOR - .003, .266, -3.42, -3.32, WHITE, b=.004)


def power():
    P = N['NVL_PDB']; ox = P['inX']
    A('base', 'power cables')
    for k, u in enumerate(LANES):
        p = [(u, .17, -3.50), (u, .17, -2.6), (u, .17, .30), (u + ox * .35, .165, .62), (ox + u, .155, .95), (ox + u, .155, 1.64)]
        sweep(spline(p, pick(5, 10)), .0278, ORANGE if k < 2 else CABLE, pick(10, 20), .12)
        turned(ox + u, .155, 1.58, [(.0265, 0), (.0275, .008), (.0278, .15)], POLY, 'z', 1, pick(10, 20))
    A('base', 'power cable clips')
    for z in (-2.93, -2.52, -1.9, -.05, .42):
        box(-.120, .120, .1955, .2115, z - .045, z + .045, POLY, r=.01, b=.003)
        for s in (-1, 1):
            sbox(s, .1125, .1195, FLOOR - .002, .206, z - .035, z + .035, POLY, b=.001)
    A('base', 'power distribution board')
    box(P['x'] - P['w'] / 2, P['x'] + P['w'] / 2, .060, .080, P['z'] - P['d'] / 2, P['z'] + P['d'] / 2, PCBK, b=.003)
    for sx in (-1, 1):
        for sz in (-1, 1):
            turned(P['x'] + sx * (P['w'] / 2 - .05), 0, P['z'] + sz * (P['d'] / 2 - .05), [(.014, FLOOR - .002), (.014, .088), (.010, .092)], SCS, 'y')
    for i, x in enumerate(P['ibcX']):
        A('base', f'bus converter {i + 1}')
        z0, z1, n = .865, 1.535, pick(11, 17)
        box(x - .148, x + .148, .0785, .165, z0, z1, CHIP, b=.004)
        box(x - .146, x + .146, .163, .196, z0 + .004, z1 - .004, FIN, b=.003)
        for k in range(n):
            bare(x - .140 + .280 * k / (n - 1), .268, (z0 + z1) / 2, pick(.009, .007), .150, z1 - z0 - .02, FIN)
        for sx in (-1, 1):
            for z in (z0 + .03, z1 - .03):
                box(x + sx * .137 - .016, x + sx * .137 + .016, .338, .349, z - .022, z + .022, SCB, r=.012, b=.003)
        box(x - .145, x + .145, .0785, .235, 1.55, 1.70, BLK, r=.006, b=.006)                        # the black block ahead of it, a comb of its own
        for k in range(pick(5, 9)):
            bare(x, .262, 1.572 + .106 * k / (pick(5, 9) - 1), .27, .060, .010, DEEP)
    A('base', 'power input block')
    box(ox - .185, ox + .185, .0785, .286, 1.712, 2.02, BLK, r=.012, b=.012)
    box(ox - .13, ox + .13, .045, .20, 2.012, 2.05, POLY, r=.01, b=.005)
    box(ox - .12, ox + .12, .2855, .2895, 1.75, 1.98, DEEP, r=.02, b=.002)
    A('base', 'center floor liner')
    box(-.855, .855, FLOOR - .0014, .0325, .56, 2.50, DEEP, b=0)


def manifold():
    M = N['NVL_MANIFOLD']; C, K = M['coupler'], M['cross']
    for i, s in enumerate((-1, 1)):
        A('base', f'manifold {"cold" if s < 0 else "warm"}')
        sbox(s, M['x'] - M['w'] / 2, M['x'] + M['w'] / 2, FLOOR - .002, M['h'] + .03, M['z'] - M['d'] / 2, M['z'] + M['d'] / 2, STEEL, r=.006, b=.010)
        screw(s * M['x'], M['h'] + .03, M['z'], .026, .010, SCB)
        for z in C['z']:
            g = [(.056, -.004), (.056, .055), (.086, .060), (.089, .070), (.089, .150), (.085, .153), (.085, .160), (.089, .163), (.089, .172), (.085, .175), (.085, .182), (.089, .185),
                 (.089, .285), (.074, .300), (.074, .500), (.082, .505), (.082, .535), (.060, .540), (.060, .580)]
            turned(s * (M['x'] - M['w'] / 2), C['y'], z, g, SILV, 'x', -s, pick(20, 44))
            a, b = C['collar'][1], C['collar'][0]
            turned(s * a, C['y'], z, [(.070, -.002), (.080, .004), (.081, .150), (.075, a - b), (.054, a - b), (.052, a - b - .058)], YEL, 'x', -s, pick(18, 36))
        sbox(s, 1.41, 1.50, FLOOR - .002, .19, M['z'] - .028, M['z'] + .028, STEEL, b=.004)
        screw(s * 1.455, .19, M['z'], .030, .014, SCB)
        A('base', f'wall pipe {"cold" if s < 0 else "warm"}')
        sweep(N['wallLines'][i], N['NVL_WALL_R'], HOSE, pick(16, 28), pick(.12, .06))
        A('base', f'cross pipe {"warm" if s < 0 else "cool"}')
        sweep(N['hoseLines'][i]['cross'], K['r'], HOSE, pick(10, 20))
        x, y, z = N['hoseLines'][i]['cross'][-1 if s > 0 else 0]                                       # the coupling its board's hose comes down into
        turned(x, 0, z, [(.050, FLOOR - .002), (.050, y - .034), (.066, y - .028), (.066, y - .004), (.062, y), (.050, y), (.048, y - .024)], SILV, 'y', 1, pick(20, 36))


def fans():
    A('base', 'fan tops')
    y = .4295
    for f in N['NVL_FANS']:
        x, z = f['x'], f['z']
        w, d = .196, .276
        plate(rect(x - w, x + w, z - d, z + d, .006, 1), [rect(x - w + .016, x + w - .016, z - d + .022, z + d - .022)], y - .004, y + .009, FITB, 'y', .003, n=1)
        box(x - .182, x + .182, y - .003, y + .0012, z - d + .020, z + d - .020, DEEP, b=0)
        for q in (-.094, .094):                                                                        # two plain bars across it
            bare(x, y + .0015, z + q, .366, .010, .030, FITB)
        for a in (-1, 1):
            for b in (-1, 1):
                box(x + a * .155 - .024, x + a * .155 + .024, y - .002, y + .0115, z + b * .245 - .020, z + b * .245 + .020, POLY, b=.003)
    A('base', 'fan bracket')
    for s in (-1, 1):
        for x in (1.23, 1.65):
            bare(s * x, .433, .20, .007, .018, .60, WALL)
        for x0, x1 in ((.805, 2.075), (.205, .635)):
            for z in (-.090, .490):
                sbox(s, x0, x1, .420, .4385, z - .006, z + .006, WALL, b=.002)
        for z in (.05, .30):                                                                           # the steel squares over the cable channel
            sbox(s, .615, .825, .342, .351, z - .022, z + .022, WALL, b=.002)
            sbox(s, .668, .772, .3445, .358, z - .055, z + .055, SILV, r=.008, b=.010)


def card_face(x, s, z0, z1, y0, y1, seed):
    """traces, printed outlines and small parts on one face of a card that stands on edge, the face at x that looks the way of s"""
    g = np.random.default_rng(seed); w, h, X = z1 - z0, y1 - y0, x + s * .0006
    chips = [(z0 + w * f, y0 + h * v, a, q) for f, v, a, q in ((.20, .56, .115, .085), (.50, .60, .150, .100), (.77, .55, .100, .075))]
    run = []
    for k, (z, y, a, q) in enumerate(chips):                                                            # a fan of traces from each chip to the edge connector, turning once at 45 degrees
        for i in range(pick(7, 12)):
            u = (i - (pick(7, 12) - 1) / 2) / pick(7, 12); zz, off = z + u * a, u * w * .20
            yb = y - q / 2; turn = yb - .012 - abs(u) * .02
            run += [bar((zz, yb), (zz, turn), .0032), bar((zz, turn), (zz + off, max(y0 + .012, turn - abs(off))), .0032)]
            if turn - abs(off) > y0 + .014:
                run.append(bar((zz + off, turn - abs(off)), (zz + off, y0 + .010), .0032))
    for i in range(pick(6, 10)):                                                                        # and a bus along the card between them
        y = y1 - .018 - i * .0072
        run.append(bar((z0 + w * .06, y), (z0 + w * .94, y), .0030))
    flat(run, X, TRACE, 'x', s)
    ink = []
    for z, y, a, q in chips:
        a, q = a / 2 + .010, q / 2 + .010
        ink += [bar((z - a, y - q), (z + a, y - q), .0024), bar((z + a, y - q), (z + a, y + q), .0024), bar((z + a, y + q), (z - a, y + q), .0024), bar((z - a, y + q), (z - a, y - q), .0024)]
    flat(ink, x + s * .0011, SILK, 'x', s)
    for z, y, a, q in chips:
        bare(x + s * .007, y, z, .018, q, a, CHIP)
    for k in range(pick(10, 22)):
        z = z0 + w * (.07 + .86 * (k + .5) / pick(10, 22))
        if all(abs(z - q[0]) > q[2] / 2 + .022 for q in chips):
            bare(x + s * .004, y0 + h * (.30 + .28 * (k % 2)), z, .010, .012, .020, TAN if k % 3 else SCS)


def edge_cards():
    """the narrow cards on edge along both walls beside Grace, each in a long socket on the board"""
    for s, z0, z1 in ((1, -2.18, -1.30), (-1, -2.02, -.90)):
        A('base', f'edge card {"left" if s < 0 else "right"}')
        x = s * 1.925
        box(x - .007, x + .007, .062, .285, z0, z1, CARD, b=.002)
        box(x - .024, x + .024, FLOOR - .001, .088, z0 + .06, z1 - .06, POLY, b=.003)
        for w in (-1, 1):
            card_face(x + w * .007, w, z0, z1, .088, .285, 7 + w)
        for z in (z0 + .045, z1 - .045):                                                                # a latch at each end of the socket, a screw over it
            box(x - .018, x + .018, .070, .190, z - .020, z + .020, WHT, r=.006, b=.004)
            turned(x - s * .012, .238, z, [(.013, 0), (.013, .026)], SCS, 'x', s)


def io_modules(acc, F):
    IO, CV, CB = F['io'], F['cover'], F['cageBoard']
    for bx in F['bays']:
        side = 'left' if bx < 0 else 'right'
        A('base', f'I/O module {side}')
        x0, x1 = bx - .63, bx + .63
        s = -1 if bx < 0 else 1
        xi, xo = (x0, x1) if s > 0 else (x1, x0)                                                       # inner and outer wall
        box(x0, x1, FLOOR - .001, .036, IO['z0'], 3.77, STEEL, b=0)
        box(x0 + .03, x1 - .03, .0352, .040, IO['z0'] + .03, CB['z0'] + .02, DEEP, b=0)
        box(*ccy(xo - s * .013, xo), FLOOR, .372, IO['z0'], CV['z0'] + .01, STEEL, b=.003)
        box(*ccy(xi, xi + s * .013), FLOOR, .228, IO['z0'] + .10, CV['z0'] + .01, STEEL, b=.003)
        box(*ccy(xi + s * .42, xo), FLOOR, .264, IO['z0'], IO['z0'] + .013, STEEL, b=.003)           # the rear wall, open at the inner corner where the cables come in
        box(*ccy(xi + s * .42, xo), .262, .275, IO['z0'] - .004, IO['z0'] + .088, STEEL, r=.006, b=.004)   # its folded top
        box(*ccy(xi, xi + s * .013), FLOOR, .264, IO['z0'], IO['z0'] + .03, STEEL, b=.003)
        for x in (bx + s * .02, bx + s * .52):
            screw(x, .275, IO['z0'] + .042, .016, .006, SCB)
        r = x1 + (0 if s > 0 else .002)                                                                # the long bracket on the right-hand wall, its tab with a captive screw
        plate(round_poly([(r, .985), (r, 1.86), (r - .08, 1.72), (r - .10, 1.66), (r - .10, 1.12), (r - .05, 1.09), (r - .05, .985)], .01, pick(1, 3)), [], .3725, .386, STEEL, 'y', .003, n=1)
        plate(rect(r - .175, r + .012, 1.80, 2.05, .035), [], .3718, .388, STEEL, 'y', .004, n=1)
        lathe([(.046, .386), (.046, .394), (.030, .398), (.030, .402), (.012, .402), (.012, .394)], SILV, (r - .085, 0, 1.925), 'y', pick(14, 32))
        for za, zb in (((.985, 1.40), (1.90, 2.05)) if acc == 'gb200' and s < 0 else ((.985, 2.05),)):   # GB200's drive cables come in under the left module's bracket
            box(r - .012, r + .001, .22, .376, za, zb, STEEL, b=.002)
        A('base', f'cage board {side}')
        box(bx - .60, bx + .60, .0355, .049, CB['z0'], CB['z1'], MASK, b=.002)
        for sx in (-1, 1):
            for z in (CB['z0'] + .20, CB['z1'] - .06):
                screw(bx + sx * .55, .049, z, .018, .010, SCS)
        for k in range(5):
            bare(bx - .28 + k * .14, .056, CB['z0'] + .14, .07, .016, .06, CHIP)
        if acc == 'gb200':
            module_board(bx, side)
        if any(abs(x - bx) < .01 for x in F['dpuX']):
            dpu_card(F, bx, side)
        A('base', f'I/O module cables {side}')
        for k in range(3):
            x = xo - s * (.055 + .046 * k)
            wire([(x, .060, IO['z0'] + .02), (x, .060, 1.3), (x, .060, 2.06), (x - s * .03, .070, 2.24 + .05 * k)], .0205, CABLE, .2)


def module_board(bx, side):
    """GB200: a small green board stands over the cables at the rear of each I/O module, two black connectors on its rear edge"""
    A('base', f'module board {side}')
    x0, x1, z0, z1, y = bx - .475, bx + .335, 1.055, 1.525, .299
    box(x0 - .02, x1 + .02, y - .012, y, z0 - .03, z1 + .07, STEEL, b=.002)
    box(x0, x1, y - .001, y + .014, z0, z1, MASK, r=.012, b=.002)
    top = y + .014
    for x in (x0 + .045, x1 - .045):
        for z in (z0 + .07, z1 - .055):
            lathe([(.034, top - .002), (.034, top + .010), (.028, top + .014)], SCS, (x, 0, z), 'y', pick(12, 26))
        for z in (z1 + .045, z0 - .014):
            turned(x, 0, z, [(.012, .036), (.012, y - .008)], SCS, 'y')
    for c in (x0 + .235, x0 + .525):
        box(c - .125, c + .125, top - .001, top + .070, z0 - .055, z0 + .165, POLY, r=.008, b=.006)
        box(c - .10, c + .10, top + .012, top + .078, z0 - .105, z0 - .03, FITB, r=.008, b=.006)
        for d in (-.05, .05):
            turned(c + d, top + .040, z0 - .20, [(.022, 0), (.022, .11)], CABLE, 'z')
    box(x0 + .20, x1 - .15, top - .0014, top + .030, z1 - .062, z1 - .032, POLY, b=.003)
    for x, z, w in ((x1 - .265, z0 + .30, .075), (x0 + .29, z0 + .31, .055), (x1 - .30, z0 + .42, .035)):
        cbox(x, top + .008, z, w, .018, w, CHIP, b=.003)
    cbox(x1 - .11, top + .016, z0 + .06, .05, .034, .10, WHT, b=.003)
    for k in range(pick(5, 12)):
        for zz in (z0 + .235, z1 - .125):
            bare(x0 + .16 + k * .5 / pick(5, 12), top + .005, zz, .020, .012, .012, TAN)
    wire([(x0 + .30, top + .02, z1 - .06), (x0 + .30, top + .03, z1 + .10), (x0 + .22, .25, z1 + .30), (x0 + .20, .245, z1 + .56)], .019, CABLE, .10)


def dpu_card(F, x, side):
    D = F['dpuCard']; y = D['y'] + .01; z0 = D['z0']
    A('base', f'BlueField-3 card {side}')
    box(x - D['w'] / 2, x + D['w'] / 2, D['y'] - .01, y, z0, 3.76, MASK, r=.01, b=.002)
    for sx in (-1, 1):
        for z in (z0 + .5, 3.5):
            turned(x + sx * .50, 0, z, [(.013, .046), (.013, D['y'] - .008)], SCS, 'y')
    s = [(.20, .15), (.20, .52), (.30, .52), (.30, 1.05), (-.44, 1.05), (-.44, .36), (-.27, .36), (-.27, .25), (-.10, .25), (-.10, .15)]
    plate(round_poly([(x + p, z0 + q) for p, q in s], .012, pick(1, 3)), [], y + .004, y + .072, FIN, 'y', .005, n=1)             # the stepped heat sink, fine pins over its near half
    cbox(x - .08, y + .003, z0 + .62, .40, .010, .40, CHIP, b=0)
    for k in range(pick(12, 20)):
        bare(x - .425 + .71 * k / (pick(12, 20) - 1), y + .092, z0 + .79, .012, .044, .48, FIN)
    lathe([(.050, y + .070), (.050, y + .080), (.030, y + .086), (.030, y + .092), (.014, y + .092), (.014, y + .084)], SILV, (x + .11, 0, z0 + .30), 'y', pick(16, 32))
    lathe([(.036, y - .002), (.036, y + .012), (.028, y + .016)], SCS, (x + (.42 if x > 0 else -.42), 0, z0 + .085), 'y', pick(16, 26))
    cbox(x + .42, y + .010, z0 + .54, .13, .022, .26, CHIP, b=.003)
    cbox(x + .43, y + .010, z0 + .30, .10, .022, .10, CHIP, b=.003)
    for q in (.42, .56, .70):                                                                           # what stands along the card's free edges: inductors, a white header, small packages
        box(x - .535, x - .460, y - .001, y + .040, z0 + q - .036, z0 + q + .036, IND, r=.008, b=.005)
    box(x - .400, x - .310, y - .001, y + .052, z0 + .215, z0 + .315, WHT, r=.006, b=.005)
    bare(x - .355, y + .053, z0 + .265, .050, .006, .060, FITB)
    cbox(x - .500, y + .009, z0 + .20, .060, .020, .090, CHIP, b=.003)
    cbox(x + .345, y + .008, z0 + .175, .050, .018, .050, CHIP, b=.003)
    for k in range(pick(8, 14)):
        bare(x + .355 + (k % 2) * .03, y + .005, z0 + .74 + k * .30 / pick(8, 14), .014, .012, .020, TAN)
    for k in range(pick(6, 9)):
        bare(x + .375 + k * .13 / pick(6, 9), y + .005, z0 + .385, .012, .012, .020, TAN)
        bare(x - .470 + k * .13 / pick(6, 9), y + .005, z0 + .345, .012, .012, .020, TAN)
    for k in range(3):
        for j in range(3):
            lathe([(.0085, y - .001), (.0085, y + .0022)], SCS, (x - .235 + k * .044, 0, z0 + .150 + j * .030), 'y', 8)


def drive_bay(F):
    dv, H, C = F['drives'], F['bpHousing'], F['driveConn']
    A('base', 'drive cage')
    x0, x1 = dv['x'][0] - .0775, dv['x'][-1] + .0775
    box(x0 - .012, x1 + .012, .388, .400, H['z0'] + .06, 3.77, STEEL, b=.003)
    box(x0 - .012, x1 + .012, FLOOR - .001, .389, H['z0'] + .06, H['z0'] + .074, STEEL, b=.002)
    for x in (x0 - .006, x1 + .006):
        box(x - .006, x + .006, FLOOR - .001, .389, H['z0'] + .07, 3.77, STEEL, b=.002)
    n = pick(7, 11)
    for k in range(n):
        for z in (H['z0'] + .10, H['z0'] + .24):
            lathe([(.012, .399), (.012, .4025)], GASK, (x0 + .07 + (x1 - x0 - .14) * k / (n - 1) + (.03 if z > H['z0'] + .2 and k < n - 1 else 0), 0, z), 'y', pick(8, 16))
    for x, z in ((x0 + .30, 2.60), (x0 + .72, 2.60), (x0 + 1.05, 2.60)):
        screw(x, .400, z, .022, .008, SCS)
    for x in C['x']:
        A('base', 'drive cable connectors')
        box(x - .105, x + .105, .070, .345, C['z'] - .035, H['z0'] + .062, POLY, r=.006, b=.006)
        for d in (-.06, 0, .06):
            bare(x + d, .347, C['z'] + .02, .030, .008, .05, FITB)
        box(x - .055, x + .055, .105, .215, C['z'] - .115, C['z'] - .03, WHT, r=.008, b=.006)
    A('base', 'console board')
    box(.50, .80, .072, .088, 2.98, 3.78, MASK, b=.002)
    for x, z in ((.53, 3.02), (.77, 3.02), (.53, 3.7), (.77, 3.7)):
        turned(x, 0, z, [(.012, FLOOR - .001), (.012, .096)], SCS, 'y')


COVER_DOTS = [(2.98, 2.09), (3.58, 2.09), (2.98, 1.83), (3.58, 1.83), (3.32, 1.965), (2.83, 1.27), (3.23, 1.27), (3.62, 1.27), (2.98, .50), (3.58, .50), (2.83, -.06), (3.23, -.06), (3.62, -.06),
              (2.98, -.83), (3.58, -.83), (2.83, -1.385), (3.23, -1.385), (3.62, -1.385), (2.98, -1.82), (3.58, -1.82), (3.32, -2.03)]
COVER_SLOTS = [(2.98, .80), (3.58, .80), (2.98, -.525), (3.58, -.525)]


def dimple(x, z, y, r=.034):
    """a pressed ring with a screw hole in it, as the covers carry"""
    lathe([(r, y - .002), (r, y + .0012), (r - .006, y + .0045), (r - .014, y + .0045), (r - .017, y + .001)], STEEL, (x, 0, z), 'y', pick(12, 30))
    lathe([(.0165, y - .001), (.0165, y + .0022)], GASK, (x, 0, z), 'y', pick(8, 20))


def cover(F):
    CV = F['cover']; y = CV['y'] + CV['t'] / 2; w = CV['w'] / 2 + .010
    A('base', 'front cover')
    box(-w, w, y - .013, y, CV['z0'], 3.800, STEEL, r=.004, b=.004)
    box(-w, w, y - .030, y - .010, CV['z0'], CV['z0'] + .012, STEEL, b=.003)
    for z, x in COVER_DOTS:
        dimple(x, z, y)
    for z, x in COVER_SLOTS:
        plate(rect(x - .078, x + .078, z - .034, z + .034, .034, pick(5, 10)), [], y - .002, y + .004, STEEL, 'y', .003, n=1)
        for d in (-.040, .040):
            lathe([(.0165, y), (.0165, y + .0052)], GASK, (x + d, 0, z), 'y', pick(8, 20))
    box(-w + .05, w - .05, y - .002, y + .006, 3.684, 3.700, STEEL, r=.008, b=.004)


# ------------------------------------------------------------------------------------------------ the part that lifts
def cold():
    n = 0
    gz, cz = N['NVL_GPU'][0][1], N['NVL_CPU'][0][1]
    for i, bx in enumerate(N['NVL_BOARD_X']):
        G = sorted(g[0] for g in N['NVL_GPU'] if g[0] * bx > 0)
        who = 'left' if bx < 0 else 'right'
        for gx in G:
            n += 1
            gpu_cover(n, gx, bx, gz)
        A('cold', f'GPU bar {who}')
        box(bx - .100, bx + .100, .131, .298, -3.50, -2.545, BLK, r=.02, b=.012)
        box(bx - .055, bx + .055, .2975, .303, -3.42, -2.66, DEEP, r=.015, b=.002)
        for s in (-1, 1):
            box(*ccy(bx + s * .099, bx + s * .1165), .160, .276, -3.33, -2.56, STEEL, b=.002)
            lathe([(.034, .290), (.034, .308), (.027, .313)], FITB, (bx + s * .062, 0, -2.76), 'y', pick(12, 26))
        box(bx - .070, bx + .090, .270, .402, -2.615, -2.490, FITB, r=.012, b=.014)
        A('cold', f'cover frame {who}')                                                                 # the light sheet behind the GPU covers, over the rear connectors
        xl, xr = ((-.795, .765) if bx < 0 else (-.765, .795))                                           # its ends stop short of the corner housing and the busbar clip's cover
        o = [(xl, -3.590), (-.40, -3.590), (-.40, -3.610), (-.13, -3.610), (-.07, -3.665), (.07, -3.665), (.13, -3.610), (.40, -3.610), (.40, -3.590), (xr, -3.590), (xr, -3.375), (xr - .09, -3.375),
             (xr - .19, -3.405), (.13, -3.405), (.10, -3.44), (-.10, -3.44), (-.13, -3.405), (xl + .19, -3.405), (xl + .09, -3.375), (xl, -3.375)]
        plate(round_poly([(bx + a, b) for a, b in o], .010, pick(1, 3)), [], .3135, .3275, WHITE, 'y', .004)
        for x in (-.345, .345):
            box(bx + x - .072, bx + x + .072, .327, .337, -3.565, -3.415, WHITE, r=.050, b=.005)
        for x in (xl + .072, xr - .072):
            lathe([(.052, .3265), (.052, .346), (.046, .352), (.030, .352), (.030, .336)], FITB, (bx + x, 0, -3.500), 'y', pick(16, 34))
        screw(bx, .3275, -3.615, .036, .016, SCB)
        for x in (-.07, .07):
            box(bx + x - .02, bx + x + .02, .29, .3145, -3.50, -3.46, BLK, b=.002)
        A('cold', f'Grace cover {who}')
        xa, xb = G[0] - .43, G[1] + .43
        o = [(xa, -2.545), (xb, -2.545), (xb, -2.235), (bx + .735, -2.215), (bx + .735, -1.425), (bx - .735, -1.425), (bx - .735, -2.215), (xa, -2.235)]
        P = round_poly(o, [.02, .02, .03, .02, .04, .04, .02, .03], pick(2, 6))
        box(bx - .32, bx + .32, .1255, .1335, cz - .32, cz + .32, CU, b=0)
        plate(inset(ccw(P), -.013), [], .131, .156, CU, 'y', .003, n=1)
        plate(P, [], .155, .284, BLK, 'y', .014)
        for x, z in ((-.69, -2.17), (.69, -2.17), (-.69, -1.47), (.69, -1.47), (-.69, -1.82), (.69, -1.82), (xa - bx + .05, -2.29), (xb - bx - .05, -2.29)):
            screw(bx + x, .284, z, .022, .010, SCB)
        x = bx + .18
        box(x - .075, x + .075, .280, .402, -1.955, -1.830, FITB, r=.012, b=.014)
        A('cold', f'network card covers {who}')
        box(G[0] - .165, G[1] + .165, .166, .250, -1.430, -1.285, BLK, r=.02, b=.010)
        for k, (x0, x1) in enumerate(((G[0] - .168, G[0] + .150), (bx - .155, bx + .155), (G[1] - .150, G[1] + .168))):
            box(x0, x1, .166, .238, -1.33, -.985, BLK, r=.060, b=.010)
            for d in (-.075, .075) if k != 1 else (0,):
                lathe([(.034, .236), (.034, .247), (.027, .251), (.014, .251), (.014, .243)], SCB, ((x0 + x1) / 2 + d, 0, -1.045), 'y', pick(12, 26))
        for k, nx in enumerate(G):                                                                      # a light bracket on each, a black slot in it
            s = 1 if k else -1
            box(nx - .145, nx + .145, .144, .1675, -1.275, -.990, CU, b=.002)
            x0, x1 = sorted((nx + s * .025, nx + s * .205))
            plate(round_poly([(x0, -1.36), (x1, -1.36), (x1, -.968), (x0, -.968)], .012, pick(1, 3)), [], .2495, .2605, WHITE, 'y', .003, n=1)
            box(x0 + .02, x1 - .055, .259, .272, -1.30, -1.21, POLY, r=.006, b=.004)
            screw((x0 + x1) / 2 + .02, .2605, -1.10, .034, .012, SCS)
            box(nx + s * .060 - .03, nx + s * .060 + .03, .232, .2515, -1.17, -1.10, WHITE, b=.002)
        for kind, way in (('Sup', 1), ('Ret', -1)):
            A('cold', f'{"supply" if kind == "Sup" else "return"} hose {who}')
            L = np.array(N['hoseLines'][i]['hose' + kind], float)
            sweep(L, N['NVL_HOSE_R'], HOSE, pick(16, 28), pick(.065, .04))
            p = L[0] if way > 0 else L[-1]                                                              # its free end: the half of a coupling, seated in the collar or the cross pipe's socket
            down = abs(p[0]) < .6
            d = np.array((0, 1, 0) if down else (-np.sign(p[0]) * 1., 0, 0))
            q = p + d * .0015
            ending(q, d, [(.056, 0), (.0625, .004), (.0625, .020), (.0585, .022), (.0585, .030), (.0625, .032), (.0625, .052), (.0535, .058)], SILV, pick(20, 36))
            ending(q + d * .002, -d, [(.038, 0), (.038, .014), (.034, .015), (.034, .018), (.038, .019), (.038, .022 if down else .034), (.032, .024 if down else .040)], SILV, pick(16, 30))


def gpu_cover(n, gx, bx, gz):
    """one GPU's cover: a pocket with the stepped block over the package and the two black hoses that serve it. The outer covers' rear corner
    is notched, so that they lift past the water couplers' housings"""
    s = 1 if gx > bx else -1
    A('cold', f'GPU cover {n}')
    xi, xo = bx + s * .118, gx + s * .430
    zr, zf = -3.442, -2.560
    outer = abs(gx) > 1
    xn = s * 1.838 if outer else xo                                                                     # its edge beside the corner housing
    def corner(d):
        if not outer:
            return round_poly([(xi + s * d, zr + d), (xo - s * d, zr + d), (xo - s * d, zf - d), (xi + s * d, zf - d)], [.03, max(.02, .19 - d), .03, .02], pick(4, 9))
        return round_poly([(xi + s * d, zr + d), (xn - s * d, zr + d), (xn - s * d, -3.140 + d), (xo - s * d, -3.140 + d), (xo - s * d, zf - d), (xi + s * d, zf - d)], [.03, max(.02, .17 - d), 0, 0, .03, .02], pick(4, 9))
    box(gx - .31, gx + .31, .126, .1325, gz - .295, gz + .295, CU, b=0)                                 # what presses on the package
    plate(corner(-.011), [], .131, .155, CU, 'y', .003, n=1)                                            # the copper base, its edge showing all round
    plate(corner(0), [], .154, .236, BLK, 'y', .012)
    plate(corner(.004), [corner(.044)], .230, .322, BLK, 'y', .010)                                     # the raised rim of the pocket
    plate(corner(.048), [], .2345, .2385, DEEP, 'y', .001, n=1)                                         # the pocket's darker floor
    a, m, h, r = xn - s * .102, -3.060, .272, .0355                                                     # the outer hose's line; the block's middle; the hoses' height and radius
    c = (xi + .044 * s + a) / 2
    box(*ccy(xi + s * .062, a + s * .052), .2375, .3100, m - .088, m + .088, PLATE, r=.022, b=.012)     # the long manifold block, a hose at each end
    step = [(-.100, -.170), (.100, -.170), (.100, -.122), (.155, -.122), (.155, .100), (.118, .100), (.118, .165), (-.080, .165), (-.080, .122), (-.155, .122), (-.155, -.098), (-.100, -.098)]
    plate([(c + s * p, m + q) for p, q in step], [], .2375, .3130, PLATE, 'y', .010)                    # its stepped middle over the package
    plate([(c + s * p * .74, m + q * .74) for p, q in step], [], .3115, .3215, BLK, 'y', .005)
    end = [(r + .0085, -.004), (r + .0095, .002), (r + .0095, .030), (r + .001, .034)]                  # a black fitting where a hose goes into something
    p1 = [(a, h, m - .05), (a, h, -3.342), (xi + s * .02, h, -3.342)]                                   # out of the block's outer end, round the rear corner, into the bar between the covers
    p2 = [(xi + s * .108, h, m + .05), (xi + s * .108, h, -2.742), (xi + s * .478, h, -2.742), (xi + s * .478, h, -2.480)]   # out of its inner end, forward and across, under the hood on Grace's cover
    wire(p1, r, BHOSE, .12, pick(12, 20)); wire(p2, r, BHOSE, .10, pick(12, 20))
    ending((a, h, m - .084), (0, 0, -1), end, FITB, pick(14, 24)); ending((xi + s * .040, h, -3.342), (s, 0, 0), end, FITB, pick(14, 24))
    ending((xi + s * .108, h, m + .084), (0, 0, 1), end, FITB, pick(14, 24)); ending((xi + s * .478, h, zf - .040), (0, 0, -1), end, FITB, pick(14, 24))
    box(*ccy(xi + s * .478 - .062, xi + s * .478 + .062), .270, .3235, -2.552, -2.330, BLK, r=.018, b=.012)   # the hood
    for x in (xo - s * .070, xi + s * .055):
        lathe([(.038, .232), (.038, .328), (.031, .334), (.021, .334), (.021, .326)], FITB, (x, 0, zf - .070), 'y', pick(16, 28))
    for z in (-2.70, -2.86):
        box(*ccy(xo - s * .046, xo - s * .076), .236, .300, z - .045, z + .045, PLATE, r=.014, b=.006)


def cables(F):
    C = F['cables']
    A('base', 'network cables')
    for c in C['densilink']:
        sweep(c['poly'], c['r'], CABLE, pick(10, 20), .08)
    A('base', 'PCIe cables')
    for h in C['host']:
        sweep(h['trunk'], h['r'], CABLE, pick(12, 22), .08)
        for leg in h['legs']:
            sweep(leg, h['legR'], CABLE, pick(8, 18), .06)
        T = np.array(h['trunk'])                                                                       # the boots where it splits
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(T, axis=0), axis=1))]
        for q in (0, d[-1] - .07):
            sweep([[np.interp(q + k * .07, d, T[:, j]) for j in range(3)] for k in (0, .5, 1)], N['MCIO']['split']['r'], FITB, pick(12, 22), .05)
    for c in C['drive']:
        sweep(c['poly'], c['r'], CABLE, pick(8, 16), .08)


# ---------------------------------------------------------------------------------------------------------- the front
def carrier(x):
    """an E1.S carrier's front: a plain body with a seam near its top, a turned-under lower lip, a column of seven square holes"""
    y0, y1, f = .046, .394, PZ + .016
    a, b = x - .0745, x + .0255
    plate(rect(a, b, .3135, y1 - .002, .003, 1), [], PZ - .05, f, BRC, 'z', .004, n=1)
    plate(rect(a, b, .0800, .3105, .003, 1), [], PZ - .05, f, BRC, 'z', .004, n=1)
    plate([(PZ - .05, y0), (f - .020, y0), (f - .001, .0795), (PZ - .05, .0795)], [], a, b, BRS, 'x', .002, n=1)
    q = [rect(x + .0365, x + .0635, .0665 + k * .0432, .0990 + k * .0432, .006, pick(1, 3)) for k in range(7)]
    plate(rect(x + .0290, x + .0735, y0, y1 - .0135), q, PZ - .053, PZ + .004, BRC, 'z', .0025, n=1)
    plate(rect(x + .0285, x + .0740, y1 - .0125, y1 - .001), [], PZ - .053, PZ + .010, BRC, 'z', .002, n=1)
    for d in (-.056, -.002):
        plate(disc(x + d, .124, .0052, pick(6, 14)), [], f - .003, f + .0012, 'Tray board edge', 'z', 0)


def bay_frame(x0, x1):
    """the folded frame round one bay of the front; gives back what its panel fills"""
    t, low, top = .024, .042, .431
    u = [(x0, low), (x0 + t, low), (x0 + t, top - t), (x1 - t, top - t), (x1 - t, low), (x1, low), (x1, top), (x0, top)]
    plate(round_poly(u, [0, 0, .005, .005, 0, 0, .006, .006], pick(1, 3)), [], 3.780, FZ, BR, 'z', pick(.007, .0045))
    return x0 + t - .003, x1 - t + .003, low - .002, top - t + .003


def network_bay(F, name, x0, x1):
    s = -1 if x1 < 0 else 1
    cx, cy, sy = F['cageX'], F['cageY'], F['storageY']
    here = lambda L: [x for x in L if x * s > 0]
    jacks = [(m['x'], m['y']) for m in F['mgmt'] if m['role'] != 'tray BMC' and m['x'] * s > 0] + ([(F['inband']['x'], F['inband']['y'])] if F['inband']['x'] * s > 0 else [])
    A('front', f'{name} bay face')
    fx0, fx1, y0, y1 = bay_frame(x0, x1)
    keep = [(x - .1335, x + .1335, cy - .0770, cy + .0770) for x in here(cx)] + [(x - .1035, x + .1035, sy - .0535, sy + .0535) for x in here(F['storageX'])] + [(x - .0915, x + .0915, y - .0600, y + .0600) for x, y in jacks]
    ports = [rect(*k, .003, 1) for k in keep]
    near = lambda x, y, m: all(x < a - m or x > b + m or y < c - m or y > d + m for a, b, c, d in keep)
    dpu, o = bool(here(F['dpuX'])), 0 if s < 0 else 3.0327                                             # the right bay's grid starts where the figure's does
    spots = [(-1.705 + (3.031 if s > 0 else 0), .297), (-1.634 + (3.031 if s > 0 else 0), .297)] if dpu else []
    pins = [(-1.115 + 3.035 * (s > 0), .274), (-1.065 + 3.035 * (s > 0), .274)] if dpu else []
    holes = []
    for r, y in enumerate((.3930, .3535, .3130, .2730, .2330, .1935, .1500, .1110, .0690)):
        for k in range(30):
            x = -2.096 + o + k * .0403
            if x > fx1 - .03 or x < fx0 + .03 or not near(x, y, .0195) or any(math.hypot(x - a, y - b) < .040 for a, b in spots + pins):
                continue
            if r == 8 and not (x > -.95 if s < 0 else x > 1.80):
                continue
            h = .0140 if r == 8 or HD and r == 0 else .0150                                             # the top row's rounded rim ends below the panel's bevel
            holes.append(rect(x - .0160, x + .0160, y - h, y + h, .0055, pick(1, 3)) if HD else rect(x - .0160, x + .0160, y - h, y + h))
    plate(rect(fx0, fx1, y0, y1), ports + holes, PZ - .014, PZ, BR, 'z', pick(0, .001), n=1)
    A('front', f'{name} bay ports')
    plate(rect(fx0 + .005, fx1 - .005, .0415, .398), [rect(a + .003, b - .003, c + .003, d - .003) for a, b, c, d in keep], PZ - .062, PZ - .058, GASK, 'z', 0)                            # the dark behind the perforation
    for x in here(cx):
        cage(x, cy, .2385, .1390, .0065, 3.30, PZ + .012)
    for x in here(F['storageX']):
        cage(x, sy, .185, .085, .0085, 3.36, PZ + .012)
    for x, y in jacks:
        rj45(x, y)
    for a, b in spots:
        lathe([(.0205, PZ - .002), (.0205, PZ + .010), (.017, PZ + .014), (.009, PZ + .014), (.009, PZ + .006)], SILV, (a, b, 0), 'z', pick(12, 26))
    for a, b in pins:
        hole(a, b, PZ, .0085, GASK, 'z')
    for x in here([q for c in cx for q in (c - .188, c + .172)]):
        plate(disc(x, .056, .0085, pick(8, 16)), [], PZ - .003, PZ + .0018, 'Tray board edge', 'z', 0)


def center_bay(F):
    A('front', 'center bay face')
    fx0, fx1, y0, y1 = bay_frame(-.8265, .8365)
    dv, C = F['drives'], F['console']
    d0, d1 = dv['x'][0] - .0815, dv['x'][-1] + .0815
    bm = next(m for m in F['mgmt'] if m['role'] == 'tray BMC')
    jx, jy0, jy1, mx = bm['x'], .078, .294, .737
    q = [rect(d0, d1, .0430, .3965, .003, 1), rect(jx - .0875, jx + .0875, jy0, jy1, .004, 1), rect(mx - .040, mx + .040, .2705, .2955, .008, pick(2, 4)), rect(mx - .045, mx + .045, .0845, .1375, .008, pick(2, 4))]
    q += [rect(mx + a - .019, mx + a + .019, .1545, .1655, .005, pick(1, 3)) for a in (-.023, .025)]
    plate(rect(fx0, fx1, y0, y1), q, PZ - .014, PZ, BR, 'z', pick(0, .001), n=1)
    plate(rect(mx - .05, mx + .05, .150, .170), [], PZ - .040, PZ - .0135, GASK, 'z', 0)
    A('front', 'drive carriers')
    box(d0 - .003, d1 + .003, .0420, .3975, PZ - .075, PZ - .049, GASK, b=0)
    for x in dv['x']:
        carrier(x)
    A('front', 'management ports')
    w, h, ry, uy, cy = .168, (jy1 - jy0) - .004, bm['y'], C['usbY'] - .038, (jy0 + jy1) / 2
    usb = rect(jx - .0665, jx + .0665, uy - .0265, uy + .0265, .004, 1)
    plate(rect(jx - w / 2, jx + w / 2, cy - h / 2, cy + h / 2, .005, 1), [[(jx + a, ry + b) for a, b in RJ], usb], 3.62, PZ + .012, SILV, 'z', .003, n=1)
    bare(jx, cy, 3.61, w * .92, h * .92, .03, POLY)
    jack_inside(jx, ry, PZ + .012)
    plate(rect(jx - .066, jx + .066, uy - .026, uy + .026), [rect(jx - .0625, jx + .0625, uy - .0225, uy + .0225)], 3.62, PZ - .004, GASK, 'z', 0)
    bare(jx, uy + .006, 3.74, .105, .013, .24, POLY)
    for k in range(4):
        bare(jx - .036 + k * .024, uy - .002, 3.750, .011, .004, .11, SFING)
    for a, m in ((-.066, AMBER), (.066, LINK)):
        plate(rect(jx + a - .009, jx + a + .009, ry + .020, ry + .038), [], PZ + .008, PZ + .0140, m, 'z', 0)
    A('front', 'console ports')
    plate(rect(mx - .0405, mx + .0405, .2700, .2960, .009, pick(2, 5)), [rect(mx - .031, mx + .031, .2765, .2895, .006, pick(2, 5))], 3.70, PZ + .008, SILV, 'z', .003, n=1)
    bare(mx, .283, 3.71, .060, .012, .02, POLY); bare(mx, .283, 3.765, .040, .0045, .10, FITB)
    plate(rect(mx - .0455, mx + .0455, .0840, .1380, .009, pick(2, 5)), [rect(mx - .036, mx + .036, .0935, .1285, .006, pick(2, 5))], 3.70, PZ + .008, SILV, 'z', .003, n=1)
    bare(mx, .111, 3.71, .070, .034, .02, POLY); bare(mx, .111, 3.765, .050, .010, .10, WHT)
    for y in (.196, .238):
        lathe([(.0135, PZ - .004), (.0135, PZ + .002), (.011, PZ + .004)], WHT, (mx, y, 0), 'z', pick(12, 24))
    for x in (.538, .637, .737):
        lathe([(.0205, PZ - .002), (.0205, PZ + .003), (.0185, PZ + .005), (.0170, PZ + .005), (.0170, PZ + .001)], BRC, (x, .345, 0), 'z', pick(16, 36))
        lathe([(.0150, PZ - .001), (.0150, PZ + .004), (.0135, PZ + .0055)], PALE, (x, .345, 0), 'z', pick(14, 36))
    A('front', 'pull tab')
    box(C['pullX'] - .0025, C['pullX'] + .0225, .080, .296, PZ - .02, FZ + .034, BLK, r=.006, b=.006)


def front(acc, F):
    network_bay(F, 'left', -2.190, -.8485)
    network_bay(F, 'right', .8515, 2.190)
    center_bay(F)
    A('front', 'bay seams')
    for x in (-.8375, .8440):
        bare(x, .236, 3.815, .021, .385, .06, GASK)
    A('front', 'panel supports')
    for x in (-2.18, 2.18):
        box(x - .012, x + .012, FLOOR - .001, .425, 3.76, 3.80, STEEL, b=.002)
    handles(BR, ears=BLK if acc == 'gb200' else BR)


def tray(acc):
    F = N['NVL_FRONT'][acc]
    chassis(); rear(); power(); manifold(); fans(); edge_cards(); io_modules(acc, F); drive_bay(F); cover(F); cables(F)
    cold()
    front(acc, F)


PIECES = {'gb200': lambda: tray('gb200'), 'gb300': lambda: tray('gb300')}
