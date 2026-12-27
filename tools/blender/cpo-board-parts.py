# The CPO level's board and the molded frame round the package (12/27/2026, Reed's close-up review: the green board was
# nearly bare and the package stood on a large blank slab). Run by build-cpo.py in its own globals, in place of the plain
# board, slab, stiffener and corner clamps. After the look of NVIDIA's photo and render of the open switch: a near-black
# board packed with small parts, and a contoured black molding round each package with screw bosses at its corners.
# Generic and representative: not a layout of that board. The parts' places are cpo_board_layout.py's, which the board's
# picture (tools/cpo-board-art.py) reads too; both packages stand on this board.
import importlib.util
_spec = importlib.util.spec_from_file_location('cpo_board_layout', HERE / 'cpo_board_layout.py')
BRD = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(BRD)

capBody = material('MLCC capacitor body', (.36, .27, .19), 0, .55)
capEnd = material('MLCC capacitor termination', (.74, .74, .72), 1, .4)
boardCap = material('Board capacitor body', (.36, .27, .19), 0, .55)
boardEnd = material('Board capacitor termination', (.70, .70, .68), 1, .42)
stageMat = material('Power stage package', (.045, .046, .05), .1, .42)
stageDie = material('Power stage lid', (.10, .10, .108), .55, .38)
chipMat = material('Board chip molding', (.028, .029, .032), .05, .5)
inductorMat = material('Power inductor body', (.17, .172, .178), .35, .5)
canMat = material('Can capacitor shell', (.62, .625, .63), .9, .36)
canMark = material('Can capacitor marking', (.03, .03, .035), .1, .6)
ivory = material('Board connector housing', (.52, .50, .44), 0, .5)
goldCap = material('Tantalum capacitor body', (.42, .30, .12), .05, .5)
frameMat = material('Package frame molding', (.02, .021, .024), .05, .46)
frameLip = material('Package frame lip', (.075, .078, .085), .1, .4)
BOARD_TOP = .07


def board_uv(o):
    """The board's picture lies over it once, from above (cpo_board_layout.py X0..X1, -Z..Z); its sides take the dark corner."""
    m = o.data; uv = m.uv_layers.new(name='UVMap') if not m.uv_layers else m.uv_layers[0]
    for f in m.polygons:
        top = f.normal.z > .5
        for li in f.loop_indices:
            c = m.vertices[m.loops[li].vertex_index].co
            uv.data[li].uv = ((c.x / CM - BRD.X0) / (BRD.X1 - BRD.X0), (-c.y / CM + BRD.Z) / (2 * BRD.Z)) if top else (.0005, .0005)
    return o


# ---- the board: a square under the package and a wing to its left, one plate ----
_w = BRD.WING
board_uv(panel('Motherboard', grid([_w['x0'], -BRD.MAIN, BRD.MAIN], [-BRD.Z, _w['z0'], BRD.Z], lambda x, z: x < -BRD.MAIN and z < _w['z0']),
               -.07, BOARD_TOP, pcb, 'CPO_BOARD', bevel=.02, round_=.35))
for _y in (-.05, -.012, .03):                 # the laminate's layers, on the edge the viewer sees
    lean(((_w['x0'] + BRD.MAIN) / 2, _y, BRD.Z), (BRD.MAIN - _w['x0'] - .9, .008, .008), laminate, 'CPO_BOARD', skip='kb')
_c = BRD.CARD
board_uv(panel('Power card', quad_outline(_c['x0'], _c['x1'], _c['z0'], _c['z1']), BOARD_TOP + .05, BOARD_TOP + _c['h'], pcb, 'CPO_BOARD', bevel=.012, round_=.1))
for _x in (_c['x0'] + .3, _c['x1'] - .3):
    lean((_x, BOARD_TOP + .025, (_c['z0'] + _c['z1']) / 2), (.3, .05, _c['z1'] - _c['z0'] - .4), black, 'CPO_BOARD', skip='bt')


# ---- its parts ----
def _part(kind, x, z, w, d, h, role, y):
    if kind == 'mlcc' or kind == 'chipr':
        al = w > d; L, W = (w, d) if al else (d, w); D = lambda l, t, q: (l, t, q) if al else (q, t, l)
        lean((x, y + h * .47, z), D(L * .5, h * .94, W * .92), boardCap if kind == 'mlcc' else chipMat, role, skip='blr' if al else 'bkf')
        for s in (-1, 1):
            lean((x + (s * L * .375 if al else 0), y + h / 2, z + (0 if al else s * L * .375)), D(L * .25, h, W), boardEnd, role, skip='b')
    elif kind == 'gold':                      # a molded tantalum: a tan body between two bent tin leads
        chamfered((x, y + h / 2, z), (w, h, d * .8), goldCap, role, .014)
        for s in (-1, 1): lean((x, y + h * .3, z + s * d * .43), (w * .7, h * .6, d * .14), boardEnd, role)
    elif kind == 'stage':
        chamfered((x, y + h / 2, z), (w, h, d), stageMat, role, .012)
        lean((x - w * .12, y + h + .002, z), (w * .46, .004, d * .72), stageDie, role)
        lean((x + w * .3, y + h + .002, z), (w * .2, .004, d * .5), stageDie, role)
    elif kind in ('qfn', 'soic', 'bga'):
        chamfered((x, y + h / 2 + .008, z), (w if kind != 'soic' else w, h, d if kind != 'soic' else d * .74), chipMat, role, .012)
        if kind == 'bga': chamfered((x, y + h + .02, z), (w * .74, .03, d * .74), stageDie, role, .012)
        if kind == 'soic':
            for s in (-1, 1):
                for k in range(4): lean((x + (k - 1.5) * w * .24, y + .025, z + s * d * .44), (.035, .03, d * .16), boardEnd, role)
        if kind == 'qfn': turned('Chip pin-1 mark', x - w * .32, z - d * .32, [(.028, y + h + .006), (.028, y + h + .0095)], stageDie, role, 8)
    elif kind == 'inductor':
        chamfered((x, y + h / 2, z), (w * .84, h, d), inductorMat, role, .025)
        for s in (-1, 1): chamfered((x + s * w * .46, y + h * .45, z), (w * .1, h * .9, d * .72), boardEnd, role, .01)
    elif kind == 'can':
        r = w * .46
        chamfered((x, y + .05, z), (w, .1, d), chipMat, role, .03)
        turned('Can capacitor', x, z, [(r * .96, y + .09), (r, y + .13), (r, y + .17), (r * .9, y + .20), (r, y + .235), (r, y + h - .045), (r * .9, y + h)], canMat, role, 18)
        a0 = math.pi * .62; n = 7; R = r * .84   # the polarity mark: a dark segment across the top
        pts = [(x + R * math.cos(a0 + (2 * math.pi - 2 * a0) * k / n), y + h + .002, z + R * math.sin(a0 + (2 * math.pi - 2 * a0) * k / n)) for k in range(n + 1)]
        _put(role, canMark, pts, [tuple(reversed(range(n + 1)))])
        for s in (-1, 1): lean((x, y + .02, z + s * d * .53), (w * .16, .04, d * .1), boardEnd, role)
    elif kind == 'standoff':
        r = w / 2
        turned('Board standoff', x, z, [(r, y), (r, y + .05), (r * .78, y + .06), (r * .78, y + h * .7), (r * .92, y + h * .78), (r * .92, y + h - .02), (r * .84, y + h), (r * .46, y + h), (r * .40, y + h - .07)], edge, role, 16)
        turned('Standoff bore', x, z, [(r * .40, y + h - .075), (r * .40, y + h - .045)], dark, role, 8)
    elif kind == 'brass':
        r = w / 2
        turned('Card screw', x, z, [(r, y), (r, y + .03), (r * .8, y + h), (r * .42, y + h), (r * .36, y + h - .04)], gold, role, 14)
        turned('Card screw socket', x, z, [(r * .36, y + h - .045), (r * .36, y + h - .022)], dark, role, 6)
    elif kind == 'white':                     # a small shrouded header
        panel('Board header', grid([x - w / 2, x - w / 2 + .05, x + w / 2 - .05, x + w / 2], [z - d / 2, z - d / 2 + .05, z + d / 2 - .05, z + d / 2], lambda u, v: abs(u - x) < w / 2 - .05 and abs(v - z) < d / 2 - .05), y, y + h, ivory, role, bevel=.01)
        lean((x, y + .03, z), (w - .1, .06, d - .1), dark, role)
        for k in range(4): lean((x, y + .15, z + (k - 1.5) * .1), (.03, .22, .03), gold, role)
    elif kind == 'slot':                      # an edge-card slot, its two rows of contacts
        panel('Board card slot', grid([x - w / 2, x - .06, x + .06, x + w / 2], [z - d / 2, z - d / 2 + .12, z + d / 2 - .12, z + d / 2], lambda u, v: abs(u - x) < .06 and abs(v - z) < d / 2 - .12), y, y + h, chipMat, role, bevel=.02)
        lean((x, y + .03, z), (.12, .06, d - .24), dark, role)
        for s in (-1, 1):
            for k in range(16): lean((x + s * (w / 2 + .03), y + .015, z + (k - 7.5) * .125), (.08, .03, .045), boardEnd, role)
        for s in (-1, 1): chamfered((x, y + h * .5, z + s * (d / 2 + .05)), (w * .7, h, .1), boardEnd, role, .02)
    else: raise ValueError(kind)


_ROLE = {'board': 'CPO_BOARD', 'ring': 'CPO_ELS'}
for _k, _x, _z, _pw, _pd, _h, _g in BRD.parts:
    _part(_k, _x, _z, _pw, _pd, _h, _ROLE[_g], BOARD_TOP + (_c['h'] if BRD.on_card(_x, _z) else .004 if _x > BRD.MAIN else 0))

# ---- the package: a laminate a little larger than what stands on it, on its socket ----
PKG = 4.06                                    # half its side: past the Broadcom-style build-up layers (3.6) and the NVIDIA-style land
panel('Package substrate', quad_outline(-PKG, PKG, -PKG, PKG), .76, 1.04, ceramic, 'CPO_PACKAGE', bevel=.02, round_=.12)
panel('Package socket', quad_outline(-3.95, 3.95, -3.95, 3.95), BOARD_TOP, .76, dark, 'CPO_PACKAGE', bevel=0)
# its edge pads, a thin gold frame just inside its rim
for _s in (-1, 1):
    for _k in range(36):
        _t = (_k - 17.5) * .2
        lean((_t, 1.042, _s * (PKG - .12)), (.11, .004, .05), gold, 'CPO_PACKAGE'); lean((_s * (PKG - .12), 1.042, _t), (.05, .004, .11), gold, 'CPO_PACKAGE')

# ---- the molded frame: from the board to just under the fibers, contoured, open in the middle ----
RIM = 1.04                                    # its lips' height, level with the substrate: the Broadcom-style cables lie on it
FLOOR = .94                                   # the channel between its two lips
BOSS = 4.80                                   # the corner bosses' places


def _sq(a, h, r):
    """How far a ray at angle a runs to the side of a square with rounded corners (half h, corner radius r)."""
    c, s = abs(math.cos(a)), abs(math.sin(a)); d = h / max(c, s)
    if c * d > h - r and s * d > h - r:       # in the corner's arc
        p = (h - r) * (c + s); d = p + math.sqrt(max(0, p * p - 2 * (h - r) ** 2 + r * r))
    return d


def _circle(a, x, z, r):
    b = x * math.cos(a) + z * math.sin(a); q = b * b - (x * x + z * z - r * r)
    return b + math.sqrt(q) if q > 0 and b > 0 else 0


_corners = [(sx * BOSS, sz * BOSS) for sx in (-1, 1) for sz in (-1, 1)]
_out = lambda a: max(_sq(a, 5.12, .5), *(_circle(a, x, z, .46) for x, z in _corners))
_in = lambda a: _sq(a, PKG + .04, .16)
# (round each boss the outline is cut at even steps of the boss's own circle, so it reads as round from near)
_round = [math.atan2(z + .46 * math.sin(a), x + .46 * math.cos(a)) % math.tau for x, z in _corners for a in (math.atan2(z, x) + math.radians(d) for d in range(-98, 99, 14))]
_angles = sorted(set(round(a, 6) for a in [math.tau * k / 96 for k in range(96) if abs((math.tau * k / 96) % (math.pi / 2) - math.pi / 4) > .085] + _round))
_at = lambda a, r: (r * math.cos(a), r * math.sin(a))


def frame_ring(name, r0, r1, y0, y1, mat, role, angles=None, bevel=.012):
    A = angles or _angles; loop = angles is None
    n = len(A); cells = [[_at(A[k], r0(A[k])), _at(A[k], r1(A[k])), _at(A[(k + 1) % n], r1(A[(k + 1) % n])), _at(A[(k + 1) % n], r0(A[(k + 1) % n]))] for k in range(n if loop else n - 1)]
    return panel(name, cells, y0, y1, mat, role, bevel=bevel, sharp=40)


frame_ring('Package frame', _in, _out, BOARD_TOP, FLOOR, frameMat, 'CPO_PACKAGE', bevel=0)
frame_ring('Package frame outer lip', lambda a: _out(a) - .09, _out, FLOOR, RIM, frameLip, 'CPO_PACKAGE')
frame_ring('Package frame inner lip', _in, lambda a: _in(a) + .08, FLOOR, RIM, frameLip, 'CPO_PACKAGE')
for _s in (-1, 1):                            # ribs across the channel, and a pocket between two of them
    for _t in (-3.3, -2.35, -1.25, -.45, .45, 1.25, 2.35, 3.3):
        lean((_t, (FLOOR + RIM) / 2 - .012, _s * 4.6), (.06, RIM - FLOOR - .02, .9), frameMat, 'CPO_PACKAGE', skip='bkf')
        lean((_s * 4.6, (FLOOR + RIM) / 2 - .012, _t), (.9, RIM - FLOOR - .02, .06), frameMat, 'CPO_PACKAGE', skip='blr')
    for _t in (-2.83, -.85, .85, 2.83):
        lean((_t, FLOOR + .004, _s * 4.6), (.5, .006, .34), chipMat, 'CPO_PACKAGE'); lean((_s * 4.6, FLOOR + .004, _t), (.34, .006, .5), chipMat, 'CPO_PACKAGE')


def boss(x, z, r, y0, y1, role, n=32, depth=.12):
    """A hollow screw boss with a brass insert, the molding's own feature in NVIDIA's render."""
    turned('Frame boss', x, z, [(r + .03, y0), (r, y0 + .06), (r, y1 - .02), (r - .02, y1), (r - .07, y1), (r - .085, y1 - .015), (r - .085, y1 - depth)], frameMat, role, n)
    turned('Frame boss lip', x, z, [(r - .012, y1 + .0005), (r - .012, y1 + .006), (r - .075, y1 + .006), (r - .075, y1 + .0005)], frameLip, role, n, ring=True)
    turned('Frame boss insert', x, z, [(.13, y1 - depth), (.13, y1 - depth + .06), (.115, y1 - depth + .07), (.07, y1 - depth + .07), (.07, y1 - depth + .02)], gold, role, 32)
    turned('Frame boss bore', x, z, [(.07, y1 - depth + .015), (.07, y1 - depth + .045)], dark, role, 12)


for _x, _z in _corners: boss(_x, _z, .33, FLOOR, 1.16, 'CPO_PACKAGE')
# the NVIDIA-style package's own: taller walls and bosses round its four open corners (nothing passes there), as the
# molding stands round NVIDIA's packages, and a pad under each fiber connector, which stood clear of the package's edge
_R = 'CPO_RING_PACKAGE'
for _sx in (-1, 1):
    for _sz in (-1, 1):
        boss(_sx * BOSS, _sz * BOSS, .40, RIM - .05, 1.62, _R, 36, .14)
        boss(_sx * 4.72, _sz * 2.35, .30, RIM - .05, 1.50, _R)
        A = [.31] + [q for q in _angles if .32 < q < 1.03] + [1.035]    # one wall round the corner, following the molding's own outline
        A = [math.atan2(_sz * math.sin(a), _sx * math.cos(a)) for a in A]
        if _sx * _sz < 0: A = A[::-1]
        h = 1.36
        frame_ring('Package frame wall', lambda a: _out(a) - .075, lambda a: _out(a) - .005, RIM - .02, h, frameMat, _R, A)
        frame_ring('Package frame wall lip', lambda a: _out(a) - .085, lambda a: _out(a) + .003, h - .002, h + .025, frameLip, _R, A)
for _i, (_e, _cn) in enumerate(zip(LAYOUT['engines'], LAYOUT['connectors'])):
    _o, _tn, _a = _e['out'], _e['tan'], _e['rot']
    # (notched since the second round: a shelf under the connector's inner half, with one prong on out under it. The engine's two
    # laser fibers come up beside the prong into the connector's underside, in open air; until then the pad ran right
    # across and they went in through its bottom. build-cpo.py checks every fiber against these parts.)
    _pad = lambda r0, r1, t0, t1: ((_cn[0] + _o[0] * (r0 + r1) / 2 + _tn[0] * (t0 + t1) / 2, 1.02, _cn[1] + _o[1] * (r0 + r1) / 2 + _tn[1] * (t0 + t1) / 2), (r1 - r0, .135, t1 - t0))
    for _p, _d in (_pad(-.35, -.13, -.225, .295), _pad(-.14, .13, -.205, .15)): box('Fiber connector pad', _p, _d, frameMat, _R, .02, _a)
print('IFX_CPO_BOARD', json.dumps({'parts': len(BRD.parts), 'package': PKG, 'frame': [PKG + .04, 5.12]}))
