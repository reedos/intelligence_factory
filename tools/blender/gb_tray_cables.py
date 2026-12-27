"""The loose cables of the GB200/GB300 trays, plug to plug, for gb-tray-kit.py (12/27/2026, second close-up review: cut ends and squashed
sleeves at the plugs, thick cables in flat facets). Where each runs is worked out in src/scenes/nvl-cable-courses.js and read here from
native.json (`courses`); tray.js lays its lines of light on the same courses. The receptacles, headers and lugs are the tray files' own.
hd: the plugs, the 12 V and the management cables go into a file of their own (gb-tray-<chip>-plugs-hd.glb)."""
from gb_tray_common import *

FLOOR, BOARD_TOP, MEZZ = N['NVL_FLOOR_Y'], N['NVL_FLOOR_Y'] + .02, N['NVL_MEZZ']['top']
M, DL = N['MCIO'], N['DENSILINK']
BOOT, PLUG, TAB = 'DensiLink cable heat-shrink boot', 'DensiLink cable plug housing', 'DensiLink cable plug pull tab (polypropylene)'
MOLD, LATCH, PWR, SIG = 'MCIO cable plug overmold', 'MCIO plug stainless latch', '12 V power cable', 'Signal cable jacket'
LOOKS.update({                                                                                        # as the tray files have them
    BOOT: ((.0037, .0040, .0048), .02, .78, 'none', 'heat-shrink sleeves on the network cables'), PLUG: ((.0091, .0097, .0116), .03, .56, 'none', 'network cable plugs'),
    TAB: ((.6867, .6584, .5647), .0, .62, 'none', 'pull tabs on the network cable plugs'), MOLD: ((.0103, .0110, .0130), .04, .50, 'none', 'PCIe cable plugs'),
    LATCH: ((.4508, .4851, .5210), .92, .62, 'Brushed', 'the latches of the PCIe plugs'), PWR: ((.0116, .0123, .0144), .05, .55, 'none', '12 V cables'),
    SIG: ((.0086, .0091, .0110), .04, .60, 'none', 'management cable')})
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
along = lambda P: np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]


def rings(S, turn, most):
    d = np.diff(S, axis=0); step = np.linalg.norm(d, axis=1); d = d / step[:, None]
    out, gone, s = [0], 0., 0.
    for i in range(1, len(S) - 1):
        gone += np.arccos(np.clip(d[i] @ d[i - 1], -1, 1)); s += step[i - 1]
        if gone >= turn or s >= most:
            out.append(i); gone = s = 0.
    return out + [len(S) - 1]


def body(S, r, mat, n):
    """a round body along the course S: r a radius, or (length along, radius) pairs with their corners kept. Both ends closed, their rims rounded"""
    S = np.asarray(S, float); full = along(S); L0 = full[-1]
    prof = np.array([(0, r), (L0, r)] if np.isscalar(r) else r, float)
    q = np.unique(np.r_[full[rings(S, rad(pick(7, 4)), pick(.16, .10))], prof[:, 0].clip(0, L0)])
    q = np.r_[0, q[(q > .008) & (q < L0 - .008)], L0]
    at = lambda s: np.stack([np.interp(s, full, S[:, k]) for k in range(3)], -1)
    C, R = at(q), np.interp(q, prof[:, 0], prof[:, 1])
    T = at(np.minimum(q + .004, L0)) - at(np.maximum(q - .004, 0)); T /= np.linalg.norm(T, axis=1)[:, None]
    e = min(.18 * R[0], .006), min(.18 * R[-1], .006)
    C = np.vstack([C[0], C[0] + T[0] * e[0], C[1:-1], C[-1] - T[-1] * e[1], C[-1]])
    R = np.r_[R[0] - e[0], R[0], R[1:-1], R[-1], R[-1] - e[1]]
    T = np.vstack([T[0], T[0], T[1:-1], T[-1], T[-1]])
    u = np.cross(T[0], (0, 1, 0) if abs(T[0][1]) < .9 else (1, 0, 0)); a = np.arange(n) / n * 2 * pi; V = []
    for c, r1, t in zip(C, R, T):
        u = u - t * (u @ t); u /= np.linalg.norm(u)
        V.append(c + r1 * (np.outer(np.cos(a), u) + np.outer(np.sin(a), np.cross(t, u))))
    m, k = len(C), np.arange(n); j = (k + 1) % n
    F = [np.c_[i * n + k, i * n + j, (i + 1) * n + j] for i in range(m - 1)] + [np.c_[i * n + k, (i + 1) * n + j, (i + 1) * n + k] for i in range(m - 1)]
    V = np.vstack(V + [C[:1], C[-1:]]); o = m * n
    F += [np.c_[np.full(n, o), j, k], np.c_[np.full(n, o + 1), (m - 1) * n + k, (m - 1) * n + j]]
    solid(V, np.concatenate(F), mat)


def between(a, b):
    return np.linspace(a, b, 9)


def tilted(lo, hi, b, mat, tip, about):
    """a box with rounded edges, turned by `tip` about the x axis through `about`"""
    lo, hi = np.array(lo, float), np.array(hi, float); c, h = (lo + hi) / 2, (hi - lo) / 2; b = min(b, h.min() * .8)
    t = np.tan(np.radians(pick([0, 45], [0, 15, 30, 45]))); V, F = [], []
    for ax in range(3):
        i, j = [(1, 2), (2, 0), (0, 1)][ax]
        g = lambda k: np.r_[-(h[k] - b) - b * t[::-1], (h[k] - b) + b * t]
        for s in (-1, 1):
            U, W = np.meshgrid(g(i), g(j), indexing='ij'); m = len(U)
            p = np.zeros((U.size, 3)); p[:, i], p[:, j], p[:, ax] = U.ravel(), W.ravel(), s * h[ax]
            q = np.clip(p, -(h - b), h - b); d = p - q
            o = sum(map(len, V)); V.append(q + d / np.linalg.norm(d, axis=1)[:, None] * b)
            a = (np.arange(m - 1)[:, None] * m + np.arange(m - 1)).ravel(); f = np.vstack([np.c_[a, a + m, a + m + 1], np.c_[a, a + m + 1, a + 1]])
            F.append((f if s > 0 else f[:, ::-1]) + o)
    V = np.concatenate(V) + c - about
    V = V @ np.array([[1, 0, 0], [0, cos(tip), -sin(tip)], [0, sin(tip), cos(tip)]]).T + about
    solid(V, np.concatenate(F), mat)


def plug_up(R, x, top, z, r, turned):
    """an MCIO plug standing in a receptacle whose top is at `top`: body, neck, the cable's own collar, its latch.
    turned: across the tray, close beside a network card's cover, so nothing of it is wider than its body"""
    w, t = R['w'] * .97, M['plug']['t']
    neck, ring, u = t * .95 if turned else max(2 * r + .014, t * .9), .004 if turned else .009, (lambda a, b: (b, a)) if turned else (lambda a, b: (a, b))
    (a, b), (na, nb) = u(w, t), u(w * .5, neck)
    cbox(x, top + .031, z, a, .066, b, MOLD, b=.007, both=True)
    cbox(x, top + .073, z, na, .030, nb, MOLD, b=.008)
    body(between((x, top + .082, z), (x, top + .112, z)), [(0, r + ring), (.012, r + ring), (.03, r + .003)], MOLD, pick(14, 28))
    if turned:
        k = 1 if x > 0 else -1                                                                         # away from the tray's middle: the cards' covers stand beside it
        box(*sorted((x + k * (t / 2 - .002), x + k * (t / 2 + .005))), top + .006, top + .058, z - w * .11, z + w * .11, LATCH, b=.002)
    else:
        box(x - w * .11, x + w * .11, top + .006, top + .058, z + t / 2 - .002, z + t / 2 + .005, LATCH, b=.002)


def plug_flat(R, x, y, z, r):
    """the same, lying in a right-angle receptacle on the card, whose face is at z"""
    w, t = R['w'] * .97, M['plug']['t']
    cbox(x, y, z - .058, w, t, .122, MOLD, b=.007, both=True)
    cbox(x, y, z - .132, w * .52, max(2 * r + .012, t * .9), .034, MOLD, b=.008, both=True)
    body(between((x, y, z - .142), (x, y, z - .174)), [(0, r + .009), (.012, r + .009), (.032, r + .003)], MOLD, pick(14, 28))
    box(x - w * .11, x + w * .11, y + t / 2 - .002, y + t / 2 + .005, z - .108, z - .012, LATCH, b=.002)


def lead(c, r, mat, n=None):
    body(c['pts'], r, mat, n or pick(12, 28))


def cables(F, acc):
    C, L = F['cables'], N['courses'][acc]
    a, b, h = DL['boot'], DL['endBoot'], DL['plug']
    for c in L['eth']:
        S, r = np.array(c['pts']), c['r']; s = along(S); n = s[-1]
        A('base', 'network cables')
        lead(c, r, CABLE, pick(14, 28))
        A('base', 'network cable plugs')
        x, z = S[0][0], S[0][2]; top = MEZZ + DL['header']['h']; zr = z - h['d'] / 2
        cbox(x, top + .014, z, h['w'], .062, h['d'], PLUG, b=.008, both=True)
        cut = lambda p, q: np.vstack([[np.interp(p, s, S[:, k]) for k in range(3)], S[(s > p) & (s < q)], [np.interp(q, s, S[:, k]) for k in range(3)]])
        k = a['len'] + .015
        body(cut(.004, k), [(0, a['r']), (k - .06, a['r']), (k - .004, r + .003)], BOOT, pick(16, 28))
        k = b['len'] + .03
        body(cut(n - k, n - .004), [(0, r + .003), (.035, b['r']), (k - .004, b['r'])], BOOT, pick(16, 28))
        o = np.array([x, top + .010, zr])                                                              # the pull tab, up the plug's rear face
        tilted((x - .021, top + .010, zr - .0055), (x + .021, top + .118, zr + .001), .0022, TAB, -.24, o)
        tilted((x - .025, top + .112, zr - .0095), (x + .025, top + .136, zr + .005), .0045, TAB, -.24, o)
    face = F['dpuCard']['z0'] + .005
    A('base', 'PCIe cables')
    for c in L['trunk']:
        lead(c, c['r'], CABLE, pick(16, 28))
        for q in c['splits']:                                                                          # the sleeve where it parts in two
            o, d, k = np.array(q['at']), np.array(q['d']), N['MCIO']['bundle']['x8'] * 1.86
            body(between(o - d * .085, o + d * .035), [(0, c['r'] + .004), (.03, k), (.112, k), (.12, k - .006)], FITB, pick(18, 28))
    for c in L['leg'] + L['pcie']:
        A('base', 'PCIe cables')
        lead(c, c['r'], CABLE, pick(14, 28))
        A('base', 'PCIe cable plugs')
        four = c['kind'] == 'drive'
        if c.get('card') or c.get('to') == 'dpu':
            plug_flat(M['ra4' if four else 'ra8'], c['x'], C['plugY'], face, c['r'])
        elif four:
            plug_up(M['v4'], c['x'], MEZZ + M['v4']['h'], c['z'], c['r'], True)
        else:
            plug_up(M['v8'], c['x'], BOARD_TOP + M['v8']['h'], c['z'], c['r'], False)
    A('base', '12 V cables')
    for c in L['bus12']:
        lead(c, c['r'], PWR)
    for c in L['module12']:                                                                            # a small connector at each end
        lead(c, c['r'], PWR)
        (ex, _, ez), (wx, y, wz) = c['pts'][0], c['pts'][-1]
        cbox(ex, .102, ez, .056, .046, .074, POLY, b=.005)
        body(between((ex, .12, ez), (ex, .143, ez)), [(0, .026), (.015, .026), (.023, .0205)], POLY, pick(14, 28))
        cbox(wx, .071, wz + .008, .078, .046, .060, POLY, b=.005)
        body(between((wx, y, wz - .015), (wx, y, wz - .042)), [(0, .0255), (.018, .0255), (.027, .0205)], POLY, pick(14, 28))
    A('base', 'management cable')
    B = N['NVL_BMC']
    for c in L['management']:
        lead(c, c['r'], SIG, pick(10, 20))
    cbox(B['x'] + .08, .078, B['z'] - B['d'] / 2 + .07, .074, .040, .046, POLY, b=.005)
