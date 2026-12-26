"""The Vera Rubin compute tray, whole: one model for the website and the Unreal build (12/26/2026, close-up finding L4.1).

What: every piece of static hardware in the tray, drawn once here from numbers read off NVIDIA's own figures of the DGX
Vera Rubin NVL72 compute tray (docs.nvidia.com, DGX VR user guide, hardware page: front, top with the lid off, closed),
at one of two levels of detail:
  web   one GLB for the page: single-step bevels, plain screws, pin rows as strips
  hd    one GLB per take-apart group for Unreal: rounded bevels, hex sockets, contact fingers, vents, knurls, pins
Same layout, part names, groups and material names in both. No picture, texture, logo, wordmark or label of NVIDIA's is
copied: shapes and places only. What the figures do not show is plain and marked representative in the layout file.

Frame and units: tray units of 10 cm (x right seen from the front, y up from the tray floor, z toward the front, origin
at the middle of the 0.9 m envelope), as src/scenes/rubin-tray-layout.js. The GLBs are in metres, +Y up.
The figure in the envelope: the front face is z = +4.5 and the rear coupler tips are z = -4.5, so the tray keeps the
0.9 m the rack gives it and the figure's own proportions to 4 percent. The pan itself ends at z = -3.74; the couplers
and the busbar clip stand out behind it, as they do in the figure.

Groups (one node each in the web file, one file each in hd). What moves, and how, is in kit-<detail>.json "groups":
  base      pan, walls, bay dividers, boards and what is soldered to them, busbar, power modules, rear connectors
  packages  the GPU, Vera, ConnectX-9 and BlueField-4 packages and the 16 SOCAMM modules
  cold      all that carries coolant: black GPU covers with their hoses, Vera covers, manifold, bay plates, couplers
  covers    black covers that carry none: over the busbar, the power board and the rear connectors
  front     the champagne face, handles, end posts, port cages and springs, drives, BlueField frame
  modules   eight optical modules for the cages (the figures show the cages empty: hide this node to match them)

Usage: blender -b --factory-startup --python-exit-code 1 -P tools/blender/rubin-tray-kit.py -- web|hd [out_dir]
out_dir defaults to tools/blender/kits/rubin-tray. Writes rubin-tray-web.glb or rubin-tray-<group>-hd.glb, kit-<detail>.json
(groups, looks, parts with boxes, counts) and layout.json (devices, ports, pins, flow routes: the numbers both builds read).
Ends with exit code 1 if a solid is open or inside out, or a flow or pin leaves the tray. Prints RUBIN_TRAY_DONE."""
import json, math, os, pathlib, random, sys
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DETAIL = ARGS[0] if ARGS else 'web'
if DETAIL not in ('web', 'hd'):
    print('RUBIN_TRAY_FAIL first argument: web or hd'); raise SystemExit(1)
HD = DETAIL == 'hd'
OUT = pathlib.Path(ARGS[1] if len(ARGS) > 1 else pathlib.Path(__file__).resolve().parent / 'kits/rubin-tray').resolve()
OUT.mkdir(parents=True, exist_ok=True)
pi, sin, cos = math.pi, math.sin, math.cos
FAIL = []
pick = lambda web, hd: hd if HD else web

# ------------------------------------------------------------------------------------------------ the figures' pixels
# Top figure (rear at the left): px along the tray, py across it. Front figure: px across, py down.
Z = lambda px: -4.5 + (px - 333) / 126.9
X = lambda py: (496.5 - py) / 131.6
FX = lambda px: (px - 800) / 312
FY = lambda py: (145 - py) / 312

# ------------------------------------------------------------------------------------------------------- the layout
SUPER_X = [-1.09, 1.09]                                            # the two superchips: the same board twice, not mirrored
GPU_Z, CPU_Z, NIC_Z, DPU_Z = -2.85, -1.30, 2.11, 2.11
GPU = [[-1.53, GPU_Z], [-0.65, GPU_Z], [0.65, GPU_Z], [1.53, GPU_Z]]
CPU = [[x, CPU_Z] for x in SUPER_X]
NIC = [[-1.53, NIC_Z], [1.53, NIC_Z]]
DPU = [0.0, DPU_Z]
CX9 = [[x + dx, z + dz] for x, z in NIC for dx in (-.21, .21) for dz in (-.21, .21)]
CX9_SIZE, DPU_SIZE, CPU_SIZE = .38, .64, (.75, .77)
PKG = {'substrate': (.84, .98), 'interposer': (.64, .76), 'die': (.32, .255), 'dieZ': .1335, 'io': (.30, .08), 'ioZ': .313,
       'hbm': (.124, .11), 'hbmX': .232, 'hbmZ': (.197, .07, -.07, -.197)}      # gpu-package.js trayPackage('rubin')
SOCAMM = {'perSide': 4, 'w': .13, 'len': .90, 'pitch': .14, 'gap': .025, 'pkg': (.11, .15), 'pkgZ': (-.295, -.125, .125, .295), 'screwZ': (-.415, 0, .415), 'screwDx': .03}
SOCAMM_AT = [{'cpu': i, 'side': s, 'k': k, 'x': cx + s * (CPU_SIZE[0] / 2 + SOCAMM['gap'] + SOCAMM['w'] / 2 + k * SOCAMM['pitch']), 'z': cz}
             for i, (cx, cz) in enumerate(CPU) for s in (-1, 1) for k in range(4)]
CAGE_X = [FX(266.5), FX(339.5), FX(1214), FX(1287.5)]              # port centres, left bay then right bay (not mirrored)
CAGE_Y = [FY(103), FY(39.5)]                                       # lower, upper
CAGE = {'w': .230, 'h': .099, 'rear': 3.46, 'mouth': 4.488}        # the opening; the cage's length (OSFP flat-top, 107.8 mm module)
DRIVE_X, DRIVE_Y = [FX(459.5), FX(1408)], [FY(104), FY(41)]
FACE_Z, PANEL_Z = 4.5, 4.43                                        # the frame's face; the recessed panel's
BF_PORT_X, BF_PORT_Y = [FX(716), FX(800)], FY(105.5)
RAIL_X = 2.03                                                      # the rear couplers (figure py 229 and 763)
COUPLER_Y = .222                                                   # half of 1U: the rack's manifold stub is at the tray's mid height
PDB = {'x0': -.80, 'x1': .80, 'z0': .40, 'z1': 1.56, 'y': .10}
IBC = [[-.42, 1.02], [.42, 1.02]]
BAR12_X = .10                                                      # the 12 V bars beside the midline, under the busbar
WALL_X, WALL_H, PAN_Z = 2.2, .430, (Z(430), 4.33)
BOARD_TOP = .0875
SUPER_BOARD = {'w': 2.0, 'z0': -3.52, 'z1': -.36}
MID_Z = -.10                                                       # the PCIe midplane, under the manifold
MID_X = [-1.89, -1.36, -.82, -.40, .40, .82, 1.36, 1.89]           # its connector housings
QD_REAR = [{'x': X(434), 'side': 'cool', 'chip': 1}, {'x': X(272), 'side': 'warm', 'chip': 1}, {'x': X(720), 'side': 'cool', 'chip': 0}, {'x': X(558), 'side': 'warm', 'chip': 0}]
QD_FRONT = [{'x': X(362), 'side': 'cool', 'bay': 1}, {'x': X(230), 'side': 'warm', 'bay': 1}, {'x': X(763), 'side': 'cool', 'bay': 0}, {'x': X(631), 'side': 'warm', 'bay': 0}]
Y = {'gpuPlate': (.236, .272), 'vera': (.236, .380), 'hose': .323, 'rail': .300, 'manifold': (.236, .392), 'busCover': (.236, .398),
     'block': (.240, .384), 'crossbar': (.262, .342), 'bayPlate': (.236, .256), 'flatHose': (.256, .298)}

# ----------------------------------------------------------------------------------------------------------- the looks
# name: (base colour linear, metallic, roughness, finish word of kit-finish.js / M_IF_HDSurface, what it is)
LOOKS = {
    'Tray champagne': ((.355, .292, .205), .92, .40, 'Blast', 'the front face, handles and end posts: champagne anodized metal'),
    'Tray champagne door': ((.375, .312, .222), .92, .36, 'Brushed', 'the four cache-drive doors, a touch lighter'),
    'Tray cover black': ((.0235, .0240, .0250), .0, .40, 'Peel', 'satin black covers: GPU plates, Vera, manifold, busbar, power board'),
    'Tray cover black deep': ((.0130, .0133, .0140), .0, .52, 'Peel', 'lower and recessed black: bay plates, ledges, liners'),
    'Tray plate black': ((.0390, .0405, .0402), .20, .44, 'Blast', 'the cold blocks over ConnectX-9 and BlueField-4: anodized, a shade lighter'),
    'Tray hose black': ((.0165, .0168, .0175), .0, .50, 'Grain', 'hoses, elbows and flat hoses'),
    'Tray fitting black': ((.0280, .0285, .0300), .0, .34, 'Grain', 'hose blocks, elbows, latches: glossier moulding'),
    'Tray gasket black': ((.0055, .0055, .0060), .0, .82, 'none', 'gaskets, seams, holes'),
    'Tray screw black': ((.030, .031, .033), .85, .30, 'Machined', 'black-oxide screws'),
    'Tray screw steel': ((.62, .63, .64), 1.0, .34, 'Machined', 'zinc-plated screws'),
    'Tray wall steel': ((.66, .67, .68), 1.0, .30, 'Brushed', 'the bright side walls and the pan'),
    'Tray spring white': ((.80, .81, .80), .35, .36, 'none', 'cage and drive springs, bright plated'),
    'Tray frame white': ((.76, .77, .77), .25, .42, 'Blast', 'the BlueField frame'),
    'Tray coupler silver': ((.80, .81, .82), .9, .30, 'Machined', 'quick couplers and coolant couplings'),
    'Tray cage steel': ((.47, .44, .375), 1.0, .34, 'Brushed', 'port cages'),
    'Tray solder mask': ((.0070, .0110, .0100), .10, .46, 'none', 'boards: near-black green solder mask (tray-pcb.js paints this material on the site)'),
    'Tray board edge': ((.030, .052, .036), .05, .55, 'none', 'the bits of bare board the figure shows green'),
    'GPU package substrate solder mask': ((.005, .018, .014), .05, .45, 'none', 'GPU package substrate (compute-blender.js finishSubstrates)'),
    'Tray package substrate': ((.0075, .0095, .0105), .10, .50, 'none', 'Vera, ConnectX-9 and BlueField-4 substrates'),
    'CoWoS-L organic redistribution interposer': ((.012, .010, .010), .10, .50, 'none', 'GPU interposer'),
    'GPU die silicon backside': ((.068, .084, .122), .35, .30, 'none', 'Rubin compute and I/O dies'),
    'Vera die silicon': ((.068, .084, .122), .60, .34, 'none', 'Vera die'),
    'HBM molded top': ((.035, .038, .045), .05, .50, 'none', 'HBM4 stacks'),
    'Tray chip lid': ((.36, .365, .37), 1.0, .36, 'Brushed', 'ConnectX-9 and BlueField-4 lids'),
    'Tray chip black': ((.013, .013, .015), .05, .48, 'none', 'moulded parts: memory, power stages, controllers'),
    'Tray inductor': ((.055, .058, .064), .35, .50, 'none', 'inductors and transformer cores'),
    'Tray passive tan': ((.36, .30, .20), .05, .60, 'none', 'ceramic capacitors'),
    'Tray busbar copper': ((.90, .52, .36), 1.0, .30, 'Brushed', 'bare copper bars and the cold plates\' contact faces'),
    'Tray contact gold': ((.83, .61, .22), 1.0, .30, 'none', 'gold-plated contacts'),
    'Tray contact silver': ((.93, .91, .86), 1.0, .24, 'none', 'silver-plated busbar fingers'),
    'Tray connector polymer': ((.012, .012, .014), .0, .52, 'Grain', 'connector housings'),
    'Tray connector white': ((.70, .69, .64), .0, .50, 'Grain', 'white connectors on the management board'),
    'Tray connector shell': ((.075, .078, .084), .9, .42, 'Blast', 'rear connector shells, dark nickel'),
    'Tray module shell': ((.53, .53, .52), 1.0, .38, 'Blast', 'optical module shells'),
    'Tray pull tab': ((.020, .021, .023), .0, .60, 'Grain', 'module pull tabs, black'),
    'Tray ferrule': ((.50, .45, .34), .0, .50, 'none', 'MPO ferrules'),
    'Tray link light': ((.38, .80, .36), .0, .40, 'none', 'link lights (emissive .3)'),
    'Tray port light amber': ((.80, .32, .26), .0, .40, 'none', 'RJ45 activity lights (emissive .2)'),
}
EMISSIVE = {'Tray link light': ((.35, .9, .35), .3), 'Tray port light amber': ((.9, .32, .24), .2)}
CH, CHD, BLK, DEEP, PLATE, HOSE, FITB, GASK, SCB, SCS = ('Tray champagne', 'Tray champagne door', 'Tray cover black', 'Tray cover black deep', 'Tray plate black',
                                                        'Tray hose black', 'Tray fitting black', 'Tray gasket black', 'Tray screw black', 'Tray screw steel')
WALL, SPRING, FRAME, SILV, CAGES, PCB, EDGE = 'Tray wall steel', 'Tray spring white', 'Tray frame white', 'Tray coupler silver', 'Tray cage steel', 'Tray solder mask', 'Tray board edge'
CHIP, IND, TAN, CU, GOLD, SFING, POLY, WHT = 'Tray chip black', 'Tray inductor', 'Tray passive tan', 'Tray busbar copper', 'Tray contact gold', 'Tray contact silver', 'Tray connector polymer', 'Tray connector white'

GROUPS = {   # node: the website's node name; word: the mesh name's middle; move: how it comes apart, metres
    'base': {'node': 'IFX_TRAY_BASE', 'word': 'hardware', 'apart_move_m': [0, 0, 0]},
    'packages': {'node': 'IFX_PACKAGE_LAYER', 'word': 'packages', 'apart_move_m': [0, .085, 0]},
    'cold': {'node': 'IFX_COOLING_LAYER', 'word': 'cooling', 'apart_move_m': [0, .20, 0]},
    'covers': {'node': 'IFX_COVER_LAYER', 'word': 'covers', 'apart_move_m': [0, .20, 0]},
    'front': {'node': 'IFX_FRONT_LAYER', 'word': 'front', 'apart_move_m': [0, 0, .22]},
    'modules': {'node': 'IFX_MODULE_LAYER', 'word': 'modules', 'apart_move_m': [0, 0, .22]},
}

# ------------------------------------------------------------------------------------------------ solids, all in numpy
STORE = {}            # (group, material) -> [positions, normals] of triangle corners
PARTS = {}            # part name -> {group, lo, hi, triangles, materials}
CTX = {'group': 'base', 'part': 'pan'}


def at(group, part):
    CTX.update(group=group, part=part)


def corner_normals(V, F, sharp=50.0, weight=None):
    """A normal per triangle corner: the area-weighted mean of the faces round its vertex that turn less than `sharp`
    from its own, so a broad face stays flat and its bevel rolls between the two faces it joins (weight: a face's extra say)"""
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    area = np.linalg.norm(n, axis=1)
    pull = area if weight is None else area * weight
    u = n / np.maximum(area, 1e-20)[:, None]
    _, inv = np.unique(np.round(V / 1e-6).astype(np.int64), axis=0, return_inverse=True)
    c = inv.ravel()[F].ravel()                                    # welded vertex of each corner
    f = np.repeat(np.arange(len(F)), 3)
    order = np.argsort(c, kind='stable')
    cs = c[order]
    start = np.flatnonzero(np.r_[True, cs[1:] != cs[:-1]])
    count = np.diff(np.r_[start, len(cs)])
    k = np.repeat(count, count)                                   # for each corner, the corners it shares its vertex with
    a = np.repeat(np.arange(len(cs)), k)
    b = np.arange(len(a)) - np.repeat(np.r_[0, np.cumsum(k)[:-1]], k) + np.repeat(np.repeat(start, count), k)
    fa, fb = f[order[a]], f[order[b]]
    w = np.where((u[fa] * u[fb]).sum(1) > cos(math.radians(sharp)), pull[fb], 0.0)
    out = np.zeros((len(cs), 3))
    np.add.at(out, order[a], u[fb] * w[:, None])
    return (out / np.maximum(np.linalg.norm(out, axis=1), 1e-20)[:, None]).reshape(-1, 3, 3)


def check(V, F):
    _, inv = np.unique(np.round(V / 1e-6).astype(np.int64), axis=0, return_inverse=True)
    t = inv.ravel()[F]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    a, b = e.min(1) * (1 << 32) + e.max(1), np.where(e[:, 0] < e[:, 1], 1, -1)
    q, i = np.unique(a, return_inverse=True)
    return not np.bincount(i, weights=b).any()


def solid(V, F, mat, closed=True, weight=None):
    """Keep a solid: wound outward by its volume, tested closed, drawn with its own normals."""
    V, F = np.asarray(V, float), np.asarray(F, int)
    if closed:
        vol = np.einsum('ij,ij->i', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum()
        if vol < 0:
            F = F[:, ::-1]
        if not check(V, F):
            FAIL.append(f'open solid: {CTX["group"]} / {CTX["part"]} / {mat}')
    keep = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 1e-12
    F = F[keep]
    put(V[F], corner_normals(V, F, weight=None if weight is None else weight[keep]), mat)


def put(P, N, mat):
    s = STORE.setdefault((CTX['group'], mat), [[], []])
    s[0].append(P); s[1].append(N)
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    p = PARTS.setdefault(CTX['part'], {'group': CTX['group'], 'lo': lo, 'hi': hi, 'triangles': 0, 'materials': set()})
    if p['group'] != CTX['group']:
        FAIL.append(f'part {CTX["part"]} in two groups')
    p['lo'], p['hi'] = np.minimum(p['lo'], lo), np.maximum(p['hi'], hi)
    p['triangles'] += len(P); p['materials'].add(mat)


def ccw(L):
    L = np.asarray(L, float)
    x, y = L[:, 0], L[:, 1]
    return L if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() > 0 else L[::-1]


def inset(L, d):
    """move a loop to its left by d (into the material: outlines run counterclockwise, holes clockwise)"""
    if not d:
        return L
    a, b = L - np.roll(L, 1, 0), np.roll(L, -1, 0) - L
    a, b = (q / np.maximum(np.linalg.norm(q, axis=1), 1e-12)[:, None] for q in (a, b))
    na, nb = np.c_[-a[:, 1], a[:, 0]], np.c_[-b[:, 1], b[:, 0]]
    m = na + nb
    m /= np.maximum((m * na).sum(1), .35)[:, None]
    return L + m * d


def cap(P, sizes):
    """triangles over an outline and its holes (a constrained Delaunay fill, so no vertex of a rim is left out)"""
    edges, k = [], 0
    for s in sizes:
        edges += [(k + q, k + (q + 1) % s) for q in range(s)]; k += s
    v, _, f, orig, _, _ = delaunay_2d_cdt([Vector(q) for q in P], edges, [], 0, 1e-7)
    if len(v) != len(P):
        FAIL.append(f'crossed outline: {CTX["group"]} / {CTX["part"]}')
        return np.zeros((0, 3), int)
    back = np.array([q[0] for q in orig])
    T = back[np.array(f, int)]
    c, a, b = P[T].mean(1), P, P[[e[1] for e in edges]]
    hit = ((a[None, :, 1] > c[:, None, 1]) != (b[None, :, 1] > c[:, None, 1])) & (c[:, None, 0] < (b[None, :, 0] - a[None, :, 0]) * (c[:, None, 1] - a[None, :, 1]) / np.where(b[None, :, 1] == a[None, :, 1], 1, b[None, :, 1] - a[None, :, 1]) + a[None, :, 0])
    T = T[hit.sum(1) % 2 == 1]
    q = P[T]
    area = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])
    return np.where((area > 0)[:, None], T, T[:, ::-1])


def tidy(L):
    """a loop without points that lie on one another"""
    L = np.asarray(L, float)
    return L[np.linalg.norm(L - np.roll(L, 1, 0), axis=1) > 3e-4]


def plate(outline, holes, w0, w1, mat, axis='y', b=.008, both=True, n=None):
    """A flat piece with holes: outline in the plane across `axis`, from w0 to w1, its edges bevelled by b (n steps)."""
    n = n or pick(2, 3)
    b = min(b, abs(w1 - w0) * .45)
    loops = [ccw(tidy(outline))] + [ccw(tidy(h))[::-1] for h in holes]
    steps = [(b * (1 - sin(k / n * pi / 2)), b * (1 - cos(k / n * pi / 2))) for k in range(n + 1)] if b > 0 else [(0, 0)]
    rings = [(d, w0 + h) for d, h in (steps if both else [(0, 0)])] + [(d, w1 - h) for d, h in reversed(steps)]
    V, F, say = [], [], []                                         # say: caps shade flat, walls next, bevels follow both
    sizes = [len(l) for l in loops]
    total = sum(sizes)
    for d, w in rings:
        for l in loops:
            V.append(np.c_[inset(l, d), np.full(len(l), w)])
    V = np.concatenate(V)
    for r in range(len(rings) - 1):
        o = r * total
        for s in sizes:
            i = np.arange(s); j = (i + 1) % s
            a, bb, c, dd = o + i, o + j, o + total + j, o + total + i
            F.append(np.c_[a, bb, c]); F.append(np.c_[a, c, dd]); say.append(np.full(2 * s, 1e3 if rings[r][0] == rings[r + 1][0] else 1.))
            o += s
    for r, flip in ((0, True), (len(rings) - 1, False)):
        o = r * total
        tri = cap(V[o:o + total, :2], sizes)
        F.append(o + (tri[:, ::-1] if flip else tri)); say.append(np.full(len(tri), 1e7))
    F = np.concatenate(F)
    U = {'y': V[:, [0, 2, 1]], 'z': V, 'x': V[:, [2, 1, 0]]}[axis]     # y: (x, z) across; z: (x, y) across; x: (z, y) across
    solid(U, F, mat, weight=np.concatenate(say))


def rect(x0, x1, y0, y1, r=0.0, n=None):
    """a rectangle with rounded corners, counterclockwise"""
    x0, x1, y0, y1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
    r = min(r, (x1 - x0) / 2 - 1e-5, (y1 - y0) / 2 - 1e-5)
    if r <= 0:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    n = n or pick(3, 6)
    out = []
    for cx, cy, a in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for k in range(n + 1):
            t = math.radians(a + 90 * k / n)
            out.append((cx + r * cos(t), cy + r * sin(t)))
    return out


def spline(P, n=None):
    """a smooth curve through points (Catmull-Rom, evenly paced)"""
    n = n or pick(5, 12)
    P = np.array(P, float)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        t0, t1, t2, t3 = np.cumsum([0] + [np.linalg.norm(v) ** .5 for v in (b - a, c - b, d - c)])
        for t in np.linspace(t1, t2, n, endpoint=False):
            A1, A2, A3 = ((v * (y - t) + w * (t - x)) / (y - x) for v, w, x, y in ((a, b, t0, t1), (b, c, t1, t2), (c, d, t2, t3)))
            B1, B2 = (A1 * (t2 - t) + A2 * (t - t0)) / (t2 - t0), (A2 * (t3 - t) + A3 * (t - t1)) / (t3 - t1)
            out.append(tuple((B1 * (t2 - t) + B2 * (t - t1)) / (t2 - t1)))
    return out + [tuple(P[-1])]


def disc(x, y, r, n=None):
    n = n or pick(10, 28)
    return [(x + r * cos(2 * pi * k / n), y + r * sin(2 * pi * k / n)) for k in range(n)]


def round_poly(P, r, n=None):
    """round the corners of a polygon: r one number or one a corner"""
    n = n or pick(4, 7)
    P = [np.array(p, float) for p in P]
    out = []
    for i, p in enumerate(P):
        q = r[i] if isinstance(r, (list, tuple)) else r
        a, b = P[i - 1] - p, P[(i + 1) % len(P)] - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        ang = math.acos(max(-1, min(1, float(a @ b))))
        if q <= 0 or ang > pi - .02:
            out.append(tuple(p)); continue
        t = min(q / math.tan(ang / 2), la * .49, lb * .49)
        q = t * math.tan(ang / 2)
        c = p + (a + b) / np.linalg.norm(a + b) * q / sin(ang / 2)
        s, e = p + a * t - c, p + b * t - c
        t0 = math.atan2(s[1], s[0]); dt = (math.atan2(e[1], e[0]) - t0 + pi) % (2 * pi) - pi
        out += [tuple(c + q * np.array([cos(t0 + dt * k / n), sin(t0 + dt * k / n)])) for k in range(n + 1)]
    return out


def box(x0, x1, y0, y1, z0, z1, mat, r=.0, b=.006, both=True, holes=()):
    plate(rect(x0, x1, z0, z1, r), list(holes), min(y0, y1), max(y0, y1), mat, 'y', b, both)


def cbox(x, y, z, w, h, d, mat, r=.0, b=.004, both=False):
    box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, mat, r, b, both)


def bare(x, y, z, w, h, d, mat):
    """a plain box, for parts of a millimetre or two"""
    s = np.array([(a, b_, c) for a in (-1, 1) for b_ in (-1, 1) for c in (-1, 1)]) * .5 * (w, h, d) + (x, y, z)
    solid(s, [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)], mat)


def lathe(profile, mat, c, axis='y', n=None):
    """turned part: profile [(radius, height)] from one end to the other along `axis`, round c; radius 0 closes an end"""
    n = n or pick(20, 40)
    prof = list(profile)
    if prof[0][0] > 0:
        prof = [(0, prof[0][1])] + prof
    if prof[-1][0] > 0:
        prof = prof + [(0, prof[-1][1])]
    V, F, idx = [], [], []
    for r, h in prof:
        if r <= 0:
            idx.append([len(V)] * n); V.append((0, 0, h))
        else:
            idx.append(list(range(len(V), len(V) + n)))
            V += [(r * cos(2 * pi * k / n), r * sin(2 * pi * k / n), h) for k in range(n)]
    for a, b in zip(idx, idx[1:]):
        for k in range(n):
            j = (k + 1) % n
            if a[k] != a[j]:
                F.append((a[k], a[j], b[k]))
            if b[k] != b[j]:
                F.append((a[j], b[j], b[k]))
    V = np.array(V, float)
    U = {'y': V[:, [0, 2, 1]], 'z': V, 'x': V[:, [2, 0, 1]]}[axis] + np.array(c, float)
    solid(U, F, mat)


def smooth(path, r, n=None):
    """a polyline in space with its corners rounded to r"""
    n = n or pick(6, 12)
    P = [np.array(p, float) for p in path]
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b = P[i - 1] - P[i], P[i + 1] - P[i]
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        ang = math.acos(max(-1, min(1, float(a @ b))))
        if ang > pi - .02:
            continue
        t = min(r / math.tan(ang / 2), la * .49, lb * .49)
        q = t * math.tan(ang / 2)
        c = P[i] + (a + b) / np.linalg.norm(a + b) * q / sin(ang / 2)
        s, e = P[i] + a * t - c, P[i] + b * t - c
        w = math.acos(max(-1, min(1, float(s @ e) / (q * q))))
        for k in range(n + 1):
            f = k / n
            out.append(c + (sin((1 - f) * w) * s + sin(f * w) * e) / sin(w) if w > 1e-3 else c + s)
    out.append(P[-1])
    return np.array(out)


def tube(path, r, mat, bend=.15, n=None, m=None):
    """a hose or pipe along a rounded path"""
    n = n or pick(14, 28)
    P = smooth(path, bend, m)
    T = np.gradient(P, axis=0)
    T[0], T[-1] = P[1] - P[0], P[-1] - P[-2]
    T /= np.linalg.norm(T, axis=1)[:, None]
    up = np.array([0, 1, 0.]) if abs(T[0][1]) < .9 else np.array([1, 0, 0.])
    V = []
    for p, t in zip(P, T):
        s = np.cross(t, up); s /= np.linalg.norm(s); up = np.cross(s, t)
        V += [p + r * (cos(2 * pi * k / n) * s + sin(2 * pi * k / n) * up) for k in range(n)]
    F = []
    for i in range(len(P) - 1):
        for k in range(n):
            j = (k + 1) % n
            a, b, c, d = i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k
            F += [(a, b, c), (a, c, d)]
    V += [P[0], P[-1]]
    e = len(V) - 2
    for k in range(n):
        j = (k + 1) % n
        F += [(e, j, k), (e + 1, (len(P) - 1) * n + k, (len(P) - 1) * n + j)]
    solid(V, F, mat)


def ribbon(path, w, y0, y1, mat, bend=.25, b=.014):
    """a flat hose in plan: path [(x, z)], width w, from y0 to y1"""
    P = smooth([(x, z, 0) for x, z in path], bend)[:, :2]
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    N = np.c_[-T[:, 1], T[:, 0]] * w / 2
    plate(np.concatenate([P + N, (P - N)[::-1]]), [], y0, y1, mat, 'y', b, n=pick(1, 4))


def screw(x, y, z, r=.03, h=.018, mat=SCB, axis='y', s=1):
    """a socket-head screw standing on y (or on z, axis='z'): a hexagon socket in hd, a plain recess on the web"""
    d = h * .62
    f = lambda q: q if s > 0 else -q
    if HD:
        c = (x, z) if axis == 'y' else (x, y) if axis == 'z' else (z, y)
        w = {'y': y, 'z': z, 'x': x}[axis]
        hexa = [(c[0] + r * .52 * cos(pi / 3 * k), c[1] + r * .52 * sin(pi / 3 * k)) for k in range(6)]
        plate(disc(*c, r, 24), [hexa], w, w + f(h), mat, axis, r * .14, n=2) if s > 0 else plate(disc(*c, r, 24), [hexa], w - h, w, mat, axis, r * .14, n=2)
        plate(disc(*c, r * .6, 12), [], *sorted((w, w + f(h - d))), GASK, axis, 0)
    else:
        lathe([(r, 0), (r, f(h * .8)), (r * .84, f(h)), (r * .5, f(h)), (r * .5, f(h - d))], mat, (x, y, z), axis, 10)


def standoff(x, z, y0, y1, r=.038):
    """a black post with a screw down its middle (the GPU plates' fasteners)"""
    lathe([(r, y0), (r, y1 - .008), (r - .008, y1), (r * .55, y1), (r * .55, y1 - .012)], FITB, (x, 0, z), 'y', pick(12, 32))


def hole(x, y, z, r, mat=GASK, axis='y', h=.0015):
    """a drilled hole, seen as a dark disc a hair above its face"""
    c = (x, z) if axis == 'y' else (x, y)
    w = y if axis == 'y' else z
    plate(disc(*c, r, pick(8, 20)), [], w - .004, w + h, mat, axis, 0)


# ----------------------------------------------------------------------------------------------------------- the parts
def chassis():
    at('base', 'pan')
    box(-WALL_X, WALL_X, 0, .035, PAN_Z[0], PAN_Z[1], WALL, b=.004)
    box(-2.12, 2.12, .035, .042, -.42, 4.30, DEEP, b=.002)                                       # the bays' black liner
    for s in (-1, 1):
        at('base', f'side wall {"left" if s < 0 else "right"}')
        x0, x1 = sorted((s * (WALL_X - .0175), s * (WALL_X + .0175)))
        slots = []
        if HD:                                                                                    # the row of slots the figure shows along the wall top
            slots = [rect(z - .10, z + .10, .395, .415, .010) for z in (-3.0, -2.35, -1.4, -.62)]
        plate(rect(PAN_Z[0], PAN_Z[1], 0, WALL_H), slots, x0, x1, WALL, 'x', .003, n=1)
        box(s * 2.105, s * 2.19, WALL_H - .014, WALL_H, PAN_Z[0] + .3, Z(788), WALL, b=.003)     # the wall's folded top edge
        for z in (-3.2, -1.9, -.4, .8, 2.0, 3.2):
            lathe([(.045, 0), (.045, s * .008), (.03, s * .016)], WALL, (s * (WALL_X + .0165), .22, z), 'x', pick(12, 28))
    at('base', 'bay dividers')
    for x in (X(384.5), X(607.5)):
        box(x - .018, x + .018, .035, .33, .95, 4.30, BLK, b=.004)
        box(x - .034, x + .034, .325, .345, .95, 4.30, BLK, b=.005)
        for z in (Z(1024), Z(1138), Z(1348), Z(1428)):
            screw(x, .345, z, .017, .006)


def ball_field(x, z, w, d):
    bare(x, .1, z, w * .92, .025, d * .92, CHIP)


def boards():
    for i, x in enumerate(SUPER_X):
        at('base', f'superchip board {i + 1}')
        box(x - SUPER_BOARD['w'] / 2, x + SUPER_BOARD['w'] / 2, .0625, BOARD_TOP, SUPER_BOARD['z0'], SUPER_BOARD['z1'], PCB, r=.03, b=.003)
        for dx in (-.93, .93):
            for z in (-3.47, -2.05, -.48):
                screw(x + dx, BOARD_TOP, z, .028, .016, SCS)
    for i, (x, z) in enumerate(GPU):                                                              # regulator rows and capacitors round each GPU
        at('base', f'GPU {i + 1} regulators')
        inner = 1 if x < SUPER_X[0 if x < 0 else 1] else -1                                       # the side facing its Vera
        ball_field(x, z, *PKG['substrate'])
        for s, skip in ((-1, 3), (1, 5 if inner > 0 else 1)):
            vrm_row(x - .36, z + s * .60, 7, -s, {skip})
        for k in range(8):
            u = -.36 + k * .103
            for s in (-1, 1):
                if not ((s < 0 and abs(u) < .1) or (s > 0 and abs(u - inner * .24) < .12)):
                    bare(x + u, .096, z + s * .512, .026, .017, .014, TAN)
    for i, (x, z) in enumerate(CPU):
        at('base', f'Vera {i + 1} regulators')
        ball_field(x, z, *CPU_SIZE)
        for s in (-1, 1):
            vrm_row(x - .24, z + s * .47, 5, -s, {1, 3})
    for i, (x, z) in enumerate(NIC):
        at('base', f'ConnectX-9 board {i + 1}')
        x0, x1 = sorted((np.sign(x) * .885, np.sign(x) * 2.13))
        box(x0, x1, .0625, BOARD_TOP, .22, CAGE['rear'] - .02, PCB, r=.03, b=.003)
        for cx, cz in [c for c in CX9 if np.sign(c[0]) == np.sign(x)]:
            ball_field(cx, cz, CX9_SIZE, CX9_SIZE)
        for k in range(9):                                                                        # point-of-load supplies ahead of and behind the chips
            for zz in (1.62, 2.60):
                if k != 4:
                    cbox(x - .42 + k * .105, .1165, zz, .08, .058, .08, IND, b=.006)
        for k in range(14):
            for zz in (1.51, 2.71):
                bare(x - .45 + k * .069, .095, zz, .03, .016, .018, TAN)
        for cx in (x - .27, x + .27):                                                             # retimer-sized parts toward the cages (representative)
            cbox(cx, .10, 3.05, .17, .025, .17, CHIP, b=.004)
            for k in range(6):
                bare(cx - .1 + k * .04, .094, 2.92, .02, .013, .012, TAN)
        for px, pz in ((x0 + .06, .95), (x1 - .06, .95), (x0 + .06, 3.3), (x1 - .06, 3.3)):
            screw(px, BOARD_TOP, pz, .028, .016, SCS)
    at('base', 'BlueField-4 board')
    box(X(604), X(431), .0625, BOARD_TOP, 1.72, 3.78, PCB, r=.03, b=.003)
    ball_field(*DPU, DPU_SIZE, DPU_SIZE)
    for k in range(5):                                                                            # its memory, a row either side (representative)
        for s in (-1, 1):
            cbox(s * .44, .10, 1.80 + k * .16, .10, .025, .13, CHIP, b=.003)
    for k in range(10):
        bare(-.32 + k * .07, .095, 2.52, .034, .016, .018, TAN)
        if k % 3:
            cbox(-.32 + k * .07, .112, 2.62, .055, .05, .07, IND, b=.005)


def vrm_row(x0, z, n, inward, skip):
    for k in range(n):
        if k in skip:
            continue
        x = x0 + k * .12
        cbox(x, .1225, z, .098, .07, .09, IND, b=.009)
        bare(x, .158, z, .06, .003, .05, 'Tray chip lid')
        bare(x, .096, z + inward * .078, .06, .018, .05, CHIP)


def packages():
    P = PKG
    for i, (x, z) in enumerate(GPU):
        at('packages', f'Rubin GPU {i + 1}')
        box(x - P['substrate'][0] / 2, x + P['substrate'][0] / 2, .1125, .1675, z - P['substrate'][1] / 2, z + P['substrate'][1] / 2, 'GPU package substrate solder mask', r=.01, b=.004)
        cbox(x, .185, z, *(P['interposer'][0], .035, P['interposer'][1]), 'CoWoS-L organic redistribution interposer', b=.002)
        for s in (-1, 1):
            cbox(x, .21, z + s * P['dieZ'], P['die'][0], .015, P['die'][1], 'GPU die silicon backside', b=.0015)
            cbox(x, .21, z + s * P['ioZ'], P['io'][0], .015, P['io'][1], 'GPU die silicon backside', b=.0015)
            for hz in P['hbmZ']:
                cbox(x + s * P['hbmX'], .21, z + hz, P['hbm'][0], .015, P['hbm'][1], 'HBM molded top', b=.0015)
        for k in range(pick(9, 18)):                                                              # decoupling round the interposer
            u = -.36 + k * .72 / (pick(9, 18) - 1)
            for s in (-1, 1):
                bare(x + u, .171, z + s * .435, pick(.026, .016), .010, .012, TAN)
    for i, (x, z) in enumerate(CPU):
        at('packages', f'Vera CPU {i + 1}')
        box(x - .375, x + .375, .1125, .1675, z - .385, z + .385, 'Tray package substrate', r=.01, b=.004)
        plate(rect(x - .345, x + .345, z - .355, z + .355, .02), [rect(x - .255, x + .255, z - .265, z + .265, .015)], .1675, .205, 'Tray chip lid', 'y', .005)
        cbox(x, .19, z, .46, .044, .48, 'Vera die silicon', b=.002)
        for k in range(8):
            for s in (-1, 1):
                bare(x - .19 + k * .054, .1705, z + s * .2525, .022, .008, .012, TAN)
    for i, (x, z) in enumerate(CX9):
        at('packages', f'ConnectX-9 {i + 1}')
        package(x, z, CX9_SIZE, .6)
    at('packages', 'BlueField-4')
    package(*DPU, DPU_SIZE, .62)
    S = SOCAMM
    for m in SOCAMM_AT:
        at('packages', f'SOCAMM {m["cpu"] + 1}-{"L" if m["side"] < 0 else "R"}{m["k"] + 1}')
        x, z = m['x'], m['z']
        cbox(x, .103, z, S['w'] - .03, .03, S['len'] - .06, POLY, b=.004)
        cbox(x, .129, z, S['w'], .02, S['len'], PCB, b=.002)
        for pz in S['pkgZ']:
            cbox(x, .1565, z + pz, S['pkg'][0], .035, S['pkg'][1], CHIP, b=.004)
        for sz in S['screwZ']:
            sx = (m['side'] if sz == 0 else -m['side']) * S['screwDx']
            screw(x + sx, .139, z + sz, .019, .018, SCS)
            bare(x - sx, .143, z + sz, .03, .010, .024, TAN)


def package(x, z, w, lid):
    h = w / 2
    box(x - h, x + h, .1125, .1675, z - h, z + h, 'Tray package substrate', r=.008, b=.003)
    box(x - h * lid * 1.25, x + h * lid * 1.25, .1675, .212, z - h * lid * 1.25, z + h * lid * 1.25, 'Tray chip lid', r=.03, b=.006, both=False)
    for k in range(6):
        for s in (-1, 1):
            bare(x + (-.5 + k / 5) * w * .7, .171, z + s * w * .435, .018, .009, .01, TAN)


def power():
    at('base', 'busbar clip')
    # the clip's two black cheeks stand out behind the cover (figure px 337 to 373), silver fingers between them
    for s in (-1, 1):
        for y0, y1 in ((.075, .185), (.215, .325)):
            box(s * .045, s * .105, y0, y1, Z(337), -3.95, POLY, r=.02, b=.008)
        for k in range(pick(4, 7)):
            y = .10 + k * .20 / (pick(4, 7) - 1)
            bare(s * .036, y, -4.27, .006, pick(.030, .018), .30, SFING)
            bare(s * .030, y, -4.33, .008, pick(.030, .018), .05, SFING)
    box(-.17, .17, .06, .335, -3.97, -3.70, POLY, r=.02, b=.010)
    for s in (-1, 1):
        screw(s * .125, .335, -3.83, .02, .012, SCS)
    at('base', 'busbar')
    # two bars over the midline from the clip to the power board: the supply over its return, a sleeve between
    for y0, y1, z1 in ((.148, .172, .62), (.190, .214, .74)):
        box(-.085, .085, y0, y1, -3.75, z1, CU, b=.004)
    box(-.092, .092, .173, .189, -3.72, .56, POLY, b=.002)
    for y, z in ((.172, .60), (.214, .71)):
        for s in (-1, 1):
            screw(s * .045, y, z - .02, .020, .012, SCS)
    at('base', '12 V bars')
    for s in (-1, 1):
        box(s * .055, s * .145, .0895, .112, -3.52, .50, CU, b=.003)
        cx = 1 if s > 0 else 0
        for z in (GPU_Z - .60, GPU_Z + .60, CPU_Z - .47, CPU_Z + .47):                            # a tab off the bar toward each regulator row
            box(s * .14, s * (.24 if z < -2 else .80), .0895, .098, z - .035, z + .035, CU, b=.002)
    at('base', 'power distribution board')
    box(PDB['x0'], PDB['x1'], PDB['y'] - .0175, PDB['y'], PDB['z0'], PDB['z1'], PCB, r=.03, b=.003)
    for x, z in ((-.74, .46), (.74, .46), (-.74, 1.50), (.74, 1.50)):
        lathe([(.03, .035), (.03, .083)], SCS, (x, 0, z), 'y', pick(8, 20)); screw(x, PDB['y'], z, .028, .016, SCS)
    y = PDB['y']
    for i, (x, z) in enumerate(IBC):
        at('base', f'bus converter {i + 1}')
        cbox(x, y + .016, z, .62, .026, .44, 'Tray chip lid', r=.02, b=.004)
        cbox(x, y + .034, z, .58, .012, .40, PCB, b=.002)
        cbox(x, y + .076, z, .20, .076, .26, IND, r=.02, b=.010)
        for s in (-1, 1):
            cbox(x, y + .066, z + s * .135, .15, .045, .018, CU, b=.003)
            for k in range(4):
                fx, fz = x + s * .18, z - .13 + k * .086
                bare(fx, y + .049, fz, .052, .018, .056, CHIP); bare(fx, y + .0605, fz, .036, .005, .042, CU)
            cbox(x + .255, y + .072, z + s * .095, .075, .068, .12, IND, b=.009)
        for k in range(6):
            bare(x - .262, y + .046, z - .15 + k * .06, .03, .014, .034, TAN)
    at('base', 'power board parts')
    for k in range(9):
        cbox(-.56 + k * .14, y + .03, 1.42, .075, .06, .075, CHIP if k % 3 else IND, r=.03, b=.008)
    for s in (-1, 1):
        cbox(s * .62, y + .045, .56, .22, .09, .12, POLY, r=.01, b=.006)                           # its 12 V outlets to the front bays
        for k in range(4):
            bare(s * .62 - .075 + k * .05, y + .091, .56, .03, .004, .07, CU)


def connectors():
    # rear blind-mate NVLink connectors, one behind each GPU: under the black strip, their mouths at the pan's rear edge
    for i, (x, _) in enumerate(GPU):
        at('base', f'NVLink connector {i + 1}')
        z0, z1, y0, y1 = -3.755, -3.510, .070, .335
        w = .30
        plate(rect(x - w, x + w, y0, y1, .02), [rect(x - w + .035, x + w - .035, y0 + .03, y1 - .03, .012)], z0, z0 + .15, 'Tray connector shell', 'z', .008)
        box(x - w, x + w, y0, y1, z0 + .14, z1, 'Tray connector shell', r=.015, b=.008)
        plate(rect(x - w + .036, x + w - .036, y0 + .031, y1 - .031), [], z0 + .09, z0 + .145, POLY, 'z', .003)
        nx, ny = pick((14, 4), (22, 8))
        for a in range(nx):
            for b in range(ny):
                bare(x - w + .075 + a * (2 * w - .15) / (nx - 1), y0 + .062 + b * (y1 - y0 - .124) / (ny - 1), z0 + .060, pick(.012, .006), pick(.020, .012), .07, GOLD)
        for s in (-1, 1):
            lathe([(.0, z0 - .012), (.012, z0 - .002), (.016, z0 + .012), (.016, z0 + .1)], SCS, (x + s * (w - .018), (y0 + y1) / 2, 0), 'z', pick(10, 24))
    at('base', 'PCIe midplane')
    for s in (-1, 1):                                                                             # in two halves: the busbar and the 12 V bars pass between them
        x0, x1 = sorted((s * .17, s * 2.10))
        box(x0, x1, .045, .228, MID_Z - .02, MID_Z + .02, PCB, b=.003)
        box(x0, x1, .035, .062, MID_Z - .075, MID_Z + .075, BLK, b=.004)
    for i, x in enumerate(MID_X):
        at('base', f'midplane connector {i + 1}')
        for s in (-1, 1):
            z = MID_Z + s * .105
            box(x - .19, x + .19, .066, .215, z - .083, z + .083, POLY, r=.01, b=.007)
            for r in range(2):
                bare(x, .115 + r * .06, z + s * .084, .32, .012, .006, GOLD)
    for i, sx in enumerate((-1, 1)):
        at('base', f'ConnectX-9 bay connector {i + 1}')                                          # the ribbed edge connector at the bay's rear (figure px 951 to 988)
        xs = sorted((X(242), X(350))) if sx > 0 else sorted((X(642), X(750)))
        box(*xs, BOARD_TOP, .215, Z(951), Z(972), POLY, r=.01, b=.008)
        box(*xs, BOARD_TOP, .180, Z(972), Z(988), POLY, b=.004)
        n = pick(18, 44)
        for k in range(n):
            bare(xs[0] + .05 + k * (xs[1] - xs[0] - .1) / (n - 1), .182, Z(980), pick(.018, .008), .006, .09, FITB)


def management():
    """the system-management module: the one narrow strip of open electronics in the figure (px 1220 to 1445, py 392 to 428)"""
    at('base', 'system management board')
    rnd = random.Random(7)
    x0, x1, z0, z1 = X(428), X(392), Z(1220), 4.26
    y = .235
    box(x0 - .012, x1 + .012, .042, .060, z0, z1, DEEP, b=.003)
    for px, pz in ((x0 + .03, z0 + .06), (x1 - .03, z0 + .06), (x0 + .03, z1 - .06), (x1 - .03, z1 - .06)):
        lathe([(.02, .05), (.02, y - .012)], SCS, (px, 0, pz), 'y', 8)
    box(x0, x1, y - .012, y, z0, z1, EDGE, r=.012, b=.002)
    box(X(424), X(397), .20, .222, Z(1194), z0 + .06, EDGE, b=.002)                                # the small green bracket board behind it
    screw(X(410), .222, Z(1201), .030, .022)
    box(x0 + .01, x1 - .01, y, y + .055, z0 + .02, z0 + .075, WHT, b=.005)                         # white board connector
    box(x0 + .02, x0 + .12, y, y + .05, z0 + .11, z0 + .19, POLY, b=.004)
    lathe([(.052, y), (.052, y + .02), (.046, y + .024)], SILV, ((x0 + x1) / 2 + .02, 0, z0 + .30), 'y', pick(14, 36))
    for k, (dx, dz, w, d, h, m) in enumerate(((.05, .30, .05, .10, .034, WHT), (.05, .43, .05, .06, .03, TAN), (.055, .53, .07, .09, .034, WHT),
                                              (.20, .47, .10, .12, .022, CHIP), (.12, .66, .16, .12, .022, CHIP), (.235, .62, .03, .20, .024, WHT))):
        cbox(x0 + dx, y + h / 2, z0 + dz, w, h, d, m, b=.004)
    # the boot drive on its carrier: a bare drive card with a plain metal label plate
    at('base', 'E1.S boot drive')
    d0, d1 = z0 + .80, z1 - .14
    box(x0 + .062, x1 - .062, y + .022, y + .032, d0, d1, PCB, b=.002)
    for k in range(4):
        cbox((x0 + x1) / 2, y + .042, d0 + .12 + k * .175, .12, .02, .13, CHIP, b=.004)
    screw((x0 + x1) / 2, y + .032, d1 - .05, .026, .016, SCS)
    cbox((x0 + x1) / 2, y + .024, d0 - .02, .20, .048, .05, POLY, b=.004)
    at('base', 'system management parts')
    for s in (-1, 1):
        xx = x0 + .018 if s < 0 else x1 - .018
        for k in range(pick(12, 26)):
            z = d0 + (d1 - d0) * k / (pick(12, 26) - 1)
            bare(xx, y + .010, z, .022, .02, rnd.choice((.03, .045)) * pick(1, .6), rnd.choice((WHT, 'Tray chip lid', TAN, CHIP, 'Tray chip lid')))
    for s in (-1, 1):                                                                             # the bright rails either side of the drive
        xx = x0 + .034 if s < 0 else x1 - .034
        for a, b in ((0, .30), (.32, .62), (.64, .98)):
            box(xx - .021, xx + .021, y, y + .050, d0 + a * (d1 - d0), d0 + b * (d1 - d0), 'Tray contact silver', b=.004)
    for k in range(pick(80, 220)):
        bare(x0 + .03 + rnd.random() * (x1 - x0 - .06), y + .006, z0 + .10 + rnd.random() * .66, .016 + rnd.random() * .014, .012, .012 + rnd.random() * .014, rnd.choice((TAN, 'Tray contact silver', 'Tray contact silver', CHIP, WHT, WHT)))
    for k in range(2):
        cbox((x0 + x1) / 2, y + .02, z1 - .10 + k * .055, .24, .04, .035, 'Tray chip lid' if k else POLY, b=.004)


def hose_block(px, py, w=.150, d=.155, y0=.270, y1=.392, r=.022):
    x, z = X(py), Z(px)
    box(x - w / 2, x + w / 2, y0, y1, z - d / 2, z + d / 2, FITB, r=r, b=.012)


def collar(x, y, z, r, w, axis, mat=HOSE):
    lathe([(r - .006, -w / 2), (r, -w / 2 + .008), (r, w / 2 - .008), (r - .006, w / 2)], mat, (x, y, z), axis, pick(12, 32))


def gpu_covers():
    yh, r = Y['hose'], .051
    for i, cx in enumerate(SUPER_X):
        at('cold', f'GPU covers {i + 1}')
        o = 0 if i else 286.5                                                                     # the second superchip is the same assembly, moved over
        P = lambda px, py: (X(py + o), yh, Z(px))
        # copper contact faces, one a GPU
        for gx, gz in [g for g in GPU if np.sign(g[0]) == np.sign(cx)]:
            box(gx - .33, gx + .33, .2215, .245, gz - .42, gz + .42, CU, r=.03, b=.004)
        y0, y1 = Y['gpuPlate']
        x0, x1, zA, zB = X(462 + o), X(245.5 + o), Z(468), Z(632)
        mid = X(354.3 + o)
        for a, b in ((x0, mid - .0035), (mid + .0035, x1)):
            box(a, b, y0, y1, zA, zB, BLK, r=.02, b=.007)
            box(a + .03, b - .03, y1 - .004, y1 + .006, zA + .035, zA + .085, BLK, r=.01, b=.004)   # the stiffening rib along the rear edge
        for px, py in ((485, 258.3), (590, 254.3), (518.3, 341.7), (518.3, 366.7), (485, 389.3), (485, 450), (590, 453.3)):
            standoff(X(py + o), Z(px), y1 - .002, y1 + .030)
        for px, py in ((486.7, 286.7), (486.7, 422.3)):
            hole(X(py + o), y1, Z(px), .014)
        at('cold', f'GPU hoses {i + 1}')
        elbow = P(556.7, 287.7)
        # block 1: the +x GPU's upright elbow with the loop hose; its return beside it; the two straight runs; the -x GPU's block
        x, _, z = elbow
        plate([(x - .072, z - .10), (x + .072, z - .10)] + [(x + .072 * cos(t), z + .03 + .072 * sin(t)) for t in np.linspace(0, pi, pick(7, 17))], [], .270, .394, FITB, 'y', .014)
        for px, py, w, d in ((557.3, 340, .165, .185), (557.3, 366.7, .165, .185), (557.3, 419.3, .165, .185)):
            hose_block(px, py + o, w, d)
        hose_block(556.7, 313.3 + o, .125, .13)
        tube([P(557, 318), P(557, 334)], .030, FITB, 0, pick(10, 24))
        loop = [P(545, 288), P(500, 288), P(500, 419.5), P(545, 419.5)]
        tube(loop, r, HOSE, .27, m=pick(7, 18))
        for py in (288, 419.5):
            x, y, z = P(535, py); collar(x, y, z, r + .010, .115, 'z')
        for a, b_, py2 in ((313.3, 580, 287), (340, 580, 341), (366.7, 580, 367.5), (419.3, 580, 426)):
            path = [P(566, a), P(596, a), P(612, (a + py2) / 2), P(632, py2)] if abs(a - py2) > 3 else [P(566, a), P(632, py2)]
            tube(path, r - .004, HOSE, .30)
            x, y, z = P(579, a); collar(x, y, z, r + .006, .12, 'z')


def vera_covers():
    y0, y1 = Y['vera']
    for i, (cx, cz) in enumerate(CPU):
        at('cold', f'Vera cover {i + 1}')
        o = 0 if i else 286.5
        q = lambda px, py: (X(py + o), Z(px))
        box(cx - .33, cx + .33, .216, .240, cz - .34, cz + .34, CU, r=.03, b=.004)
        T = [q(620.5, 468), q(620.5, 238), q(696.5, 238), q(696.5, 287.5), q(838, 287.5), q(838, 420), q(696.5, 420), q(696.5, 468)]
        plate(round_poly(T, [.08, .08, .10, .024, .024, .024, .024, .10]), [], y0 + .02, y1, BLK, 'y', .012)
        x0, z0 = q(657, 418.5); x1, z1 = q(832, 289)
        box(x0, x1, y1 - .004, y1 + .006, z0, z1, BLK, r=.045, b=.005)                             # the raised flat panel over the CPU
        for py in (249, 457.3):
            hole(*np.insert(q(685, py), 1, y1), .050, h=.001); screw(q(685, py)[0], y1 - .004, q(685, py)[1], .042, .008)
        # the ledges over the SOCAMM rows either side, three holes each, and the thin rails outside them
        for a, b_, rail in ((261.5, 286, (245, 258.5)), (422, 448.5, (451, 460))):
            xa, za = q(698.5, b_); xb, zb = q(760, a)
            box(xa, xb, y0 + .02, .352, za, zb, BLK, r=.012, b=.008)
            for px in (716.7, 728, 739.3):
                hole((xa + xb) / 2, .352, Z(px), .013 if px == 728 else .018)
            xa, za = q(698.5, rail[1]); xb, zb = q(762, rail[0])
            box(xa, xb, y0 + .02, .300, za, zb, DEEP, r=.012, b=.006)
            for px in (709, 734, 753):
                screw((xa + xb) / 2, .300, Z(px), .016, .008)
        # the sliver of board that shows at the cover's front edge
        at('base', f'superchip board edge {i + 1}')
        xa, za = q(832.5, 420); xb, zb = q(840.5, 288)
        box(xa, xb, .30, .312, za, zb, EDGE, b=.002)
        for k, py in enumerate((341, 365.5, 384)):
            x, z = q(838, py)
            cbox(x, .320, z, .032, .016, .022, WHT, b=.003)
        for k in range(pick(5, 14)):
            bare(xa + .12 + k * (xb - xa - .24) / (pick(5, 14) - 1), .316, za + .02, .022, .008, .014, TAN)


def quick(x, z, s, y=.312):
    """a quick coupler between hose and manifold: silver body, knurled sleeve; s: the way its hose side points"""
    prof = [(.060, -.120), (.084, -.116), (.090, -.106), (.090, .012), (.082, .020), (.082, .038), (.087, .044), (.087, .070), (.082, .076), (.082, .086), (.090, .092), (.090, .110), (.084, .118), (.060, .120)]
    lathe([(r, h * s) for r, h in prof][::1 if s > 0 else -1], SILV, (x, y, z), 'z', pick(18, 48))
    if HD:
        for k in range(36):
            t = 2 * pi * k / 36
            bare(x + .0905 * cos(t), y + .0905 * sin(t), z - s * .048, .006, .006, .090, SILV)


def manifold():
    at('cold', 'internal manifold')
    y0, y1 = Y['manifold']
    L = [(788.5, 206.8), (969, 206.8), (969, 240), (941.7, 240), (941.7, 351.5), (969.5, 351.5), (969.5, 421), (941.7, 421)]
    L += [(941.7, 572), (969.5, 572), (969.5, 641.5), (941.7, 641.5), (941.7, 753), (969, 753), (969, 786.2), (788.5, 786.2)]
    L += [(788.5, 706.5), (841.5, 706.5), (841.5, 574), (788.5, 574), (788.5, 528.5), (841.5, 528.5), (841.5, 465), (788.5, 465), (788.5, 420.5), (841.5, 420.5), (841.5, 287.2), (788.5, 287.2)]
    out = [(max(-2.165, min(2.165, X(py))), Z(px)) for px, py in L]
    plate(round_poly(out, .012, pick(1, 4)), [], y0, y1, BLK, 'y', .011)
    box(X(643), X(350), y1 - .004, y1 + .007, Z(844), Z(937.5), BLK, r=.045, b=.005)               # the raised panel at its middle
    box(X(572), X(421), .240, .345, Z(940), Z(973), DEEP, b=.006)                                 # the step down to the power board, either side of its tongue
    for py in (437, 556):
        plate([(X(py) + .068 * cos(t), Z(942.5) + .068 * sin(t)) for t in np.linspace(0, pi, pick(9, 19))], [], .343, .352, BLK, 'y', .003)
    for px in (848.5, 933):
        hole(0, y1 + .007, Z(px), .036, h=.001); screw(0, y1 + .005, Z(px), .030, .008)
    for py0 in (215.3, 374.5, 392, 583, 600, 767):                                                 # the bolt pairs along its front tabs
        for px in (954, 965):
            hole(X(py0), y1, Z(px), .021)
    for q in QD_REAR:
        at('cold', 'manifold quick couplers')
        quick(q['x'], Z(774), 1)
        lathe([(.052, Z(752)), (.052, Z(764))], FITB, (q['x'], .312, 0), 'z')
    for q in QD_FRONT:
        at('cold', 'manifold quick couplers')
        quick(q['x'], Z(985), -1)


def rear_loop():
    for s, name in ((-1, 'cold inlet'), (1, 'hot outlet')):
        at('cold', f'{name} coupling')
        x = s * RAIL_X
        y = COUPLER_Y
        # the coupling the rack's manifold meets: nose, grooves, hexagon, flange (figure px 333 to 396)
        lathe([(.056, -4.50), (.085, -4.488), (.088, -4.470), (.088, -4.205), (.080, -4.195), (.080, -4.170), (.100, -4.155), (.100, -4.125), (.082, -4.115), (.082, -4.090)],
              SILV, (x, y, 0), 'z', pick(24, 64))
        lathe([(.115, -4.098), (.128, -4.088), (.128, -4.010), (.115, -4.000), (.115, -3.985)], SILV, (x, y, 0), 'z', 8)
        lathe([(.045, -4.502), (.045, -4.501)], GASK, (x, y, 0), 'z', pick(16, 40))
        lathe([(.0895, -4.40), (.0895, -4.385)], GASK, (x, y, 0), 'z', pick(24, 64))
        x0, x1 = sorted((s * 1.862, s * 2.168))
        box(x0, x1, .045, .420, -3.99, Z(452), BLK, r=.02, b=.016)                                 # the black corner block
        for dy in (.10, .355):
            screw(s * 1.90, dy, -3.99, .022, .012, SCB, 'z', -1)
        lathe([(.070, Z(452) - .01), (.078, Z(454)), (.078, Z(460)), (.066, Z(463))], SILV, (x, Y['rail'], 0), 'z', pick(18, 48))
        at('cold', f'{name} hose')
        yR = Y['rail']
        tube([(x, yR, Z(460)), (x, yR, Z(640)), (x + s * .012, yR + .004, Z(690)), (x + s * .012, yR + .004, Z(792))], .068, HOSE, .5, pick(14, 36))
        collar(x, yR, Z(545), .079, .42, 'z')


def bays():
    for i, s in enumerate((-1, 1)):
        at('cold', f'ConnectX-9 bay plate {i + 1}')
        o = 0 if s > 0 else 402.5                                                                  # the second bay is the same, moved over (py 209 -> 611.5)
        q = lambda px, py: (X(py + o), Z(px))
        y0, y1 = Y['bayPlate']
        for cx, cz in [c for c in CX9 if np.sign(c[0]) == s]:
            box(cx - .15, cx + .15, .216, .242, cz - .15, cz + .15, CU, r=.02, b=.004)
        # the black plate over the board, open round the edge connector and the cages
        a = [q(991, 378), q(991, 336), q(991, 253), q(991, 213), q(1340, 213), q(1340, 268), q(1346, 268), q(1346, 378)]
        plate(round_poly(a, .02, pick(1, 3)), [], y0, y1, DEEP, 'y', .005)
        box(*[v for p in zip(q(992, 334), q(1095, 253)) for v in p][0:2], y1 - .003, .300, Z(992), Z(1096), BLK, r=.05, b=.008)   # the flat raised plate behind the crossbar
        hole(X(295.5 + o), .300, Z(1018), .020)
        # crossbar with its two captive screws, notched round the cold block
        cb = [q(1098, 381), q(1098, 209), q(1145, 209), q(1145, 240), q(1123.5, 240), q(1123.5, 350.5), q(1145, 350.5), q(1145, 381)]
        plate(round_poly(cb, [.07, .07, .07, .024, .03, .03, .024, .07]), [], Y['crossbar'][0], Y['crossbar'][1], BLK, 'y', .012)
        for py in (219.5, 370.5):
            x, z = q(1108.5, py); hole(x, Y['crossbar'][1], z, .056, h=.001); screw(x, Y['crossbar'][1] - .003, z, .046, .010)
        at('cold', f'ConnectX-9 cold block {i + 1}')
        x0, z0 = q(1125, 349.3); x1, z1 = q(1219, 240.7)
        box(x0, x1, Y['block'][0], Y['block'][1], z0, z1, PLATE, r=.012, b=.010)
        box(q(0, 337)[0], q(0, 252)[0], .254, .266, z1 - .02, Z(1258), BLK, r=.02, b=.005)                  # the flat manifold step ahead of it
        at('cold', f'ConnectX-9 bay hoses {i + 1}')
        fh = Y['flatHose']
        ribbon([q(1216, 257.5), q(1240, 257.5), q(1285, 239.5), q(1338, 239.5)], .145, *fh, HOSE)   # to the drives
        ribbon([q(1216, 295), q(1290, 295), q(1330, 290.5), q(1352, 290.5)], .140, *fh, HOSE)       # to each cage column
        ribbon([q(1216, 316.5), q(1290, 316.5), q(1330, 321.5), q(1352, 321.5)], .140, *fh, HOSE)
        yh = .298
        x, _z = q(1160, 363.5)
        tube([(x, yh, Z(1142)), (x, yh, Z(1226)), (X(353 + o) , yh, Z(1236)), (X(334 + o), yh, Z(1236))], .036, HOSE, .13)
        collar(x, yh, Z(1180), .045, .44, 'z')
        # the S hoses from the quick couplers to the block
        for qp, py1, lat in ((230, 236, 1), (362, 356, -1)):
            tube([(X(qp + o), .312, Z(1000)), (X(qp + o), .312, Z(1028)), (X(qp + o), .300, Z(1040)), (X(qp + (30 if lat > 0 else -30) + o), .300, Z(1050)),
                  (X(qp + (26 if lat > 0 else -26) + o), .300, Z(1078)), (X(py1 + o), .300, Z(1108))], .042, HOSE, .12, m=pick(5, 12))
        for py, w in ((225, .19), (367.5, .19)):                                                   # latch housings beside them
            x, z = q(1012, py)
            box(x - w / 2, x + w / 2, .245, .335, Z(1002), Z(1034), FITB, r=.015, b=.010)
            plate(rect(x - .065, x + .065, Z(1019), Z(1033), .02), [rect(x - .042, x + .042, Z(1023), Z(1030), .012)], .332, .345, FITB, 'y', .004)
        x, z = q(1070, 222.5)
        plate(rect(x - .055, x + .055, z - .135, z + .135, .055), [], .30, .345, FITB, 'y', .012)   # the thumb latch at the wall
        for px, py in ((1272, 222.7), (1272, 367)):
            hole(X(py + o), y1, Z(px), .013)
    at('cold', 'BlueField-4 bay plate')
    a = [(X(604), Z(1099)), (X(389.5), Z(1099)), (X(389.5), Z(1190)), (X(430.5), Z(1190)), (X(430.5), Z(1335)), (X(604), Z(1335))]
    plate(round_poly(a, .02, pick(1, 3)), [], *Y['bayPlate'], DEEP, 'y', .005)
    box(-.24, .24, .216, .242, DPU[1] - .24, DPU[1] + .24, CU, r=.02, b=.004)
    cb = [(X(606), Z(1098)), (X(387.5), Z(1098)), (X(387.5), Z(1145)), (X(419), Z(1145)), (X(419), Z(1123.5)), (X(574), Z(1123.5)), (X(574), Z(1145)), (X(606), Z(1145))]
    plate(round_poly(cb, [.07, .07, .07, .024, .03, .03, .024, .07]), [], *Y['crossbar'], BLK, 'y', .012)
    for py in (398.5, 595):
        hole(X(py), Y['crossbar'][1], Z(1108.5), .056, h=.001); screw(X(py), Y['crossbar'][1] - .003, Z(1108.5), .046, .010)
    at('cold', 'BlueField-4 cold block')
    box(X(573.5), X(420), Y['block'][0], Y['block'][1], Z(1125), Z(1219), PLATE, r=.012, b=.010)
    at('cold', 'BlueField-4 bay hoses')
    for py, w, px in ((496, .092, 1380), (531.5, .092, 1380), (559, .088, 1328)):
        box(X(py) - w / 2, X(py) + w / 2, *Y['flatHose'], Z(1216), Z(px), HOSE, b=.012)
    box(X(550), X(505), .253, .272, Z(1216), Z(1271), BLK, r=.04, b=.006)
    tube([(X(583), .298, Z(1140)), (X(583), .298, Z(1150)), (X(593), .298, Z(1162)), (X(593), .298, Z(1252))], .036, HOSE, .11)
    cbox(X(592), .295, Z(1252), .11, .07, .10, FITB, r=.015, b=.008)
    cbox(X(592), .318, Z(1260), .06, .05, .04, WHT, r=.01, b=.005)
    box(X(482), X(448), .253, .285, Z(1290), Z(1333), BLK, r=.02, b=.007)                          # the plain raised pocket by the frame
    screw(X(464.7), .256, Z(1288), .018, .010)


def covers():
    at('covers', 'busbar cover')
    y0, y1 = Y['busCover']
    x0, x1 = X(528), X(463.5)
    # a lid with skirts: open underneath, over the clip's body and the bars
    box(x0, x1, y1 - .028, y1, Z(373), Z(840), BLK, r=.012, b=.009)
    for x in (x0 + .012, x1 - .012):
        box(x - .011, x + .011, y0, y1 - .012, Z(374), Z(839), BLK, b=.003)
    box(x0 + .01, x1 - .01, y0, y1 - .012, Z(374), Z(374) + .022, BLK, b=.003)
    box(x0 + .02, x1 - .02, y1 - .006, y1 + .005, Z(626), Z(838), BLK, r=.02, b=.004)              # its slightly higher front half
    for py in (456, 535.5):                                                                        # the two ears near its rear
        s = 1 if py < 496 else -1
        plate(round_poly([(X(463.5 if s > 0 else 528) - s * .02, Z(436)), (X(463.5 if s > 0 else 528) + s * .085, Z(436)), (X(463.5 if s > 0 else 528) + s * .085, Z(456)), (X(463.5 if s > 0 else 528) - s * .02, Z(456))], .03),
              [], y1 - .035, y1 - .012, BLK, 'y', .006)
        screw(X(463.5 if s > 0 else 528) + s * .035, y1 - .012, Z(446), .024, .012)
    at('covers', 'rear connector cover')
    for a, b in ((462.5, 251), (743, 529)):                                                        # the black strip over the NVLink connectors
        box(X(a), X(b), .345, .368, Z(430.5), Z(469.5), DEEP, r=.01, b=.008)
        box(X(a), X(b), .290, .350, Z(466), Z(469.5), DEEP, b=.004)
        m = (a + b) / 2 - .5
        lathe([(.075, .366), (.075, .380), (.065, .388), (.036, .388), (.036, .374)], FITB, (X(m), 0, Z(460)), 'y', pick(16, 40))
        lathe([(.036, .372), (.036, .386), (.024, .386), (.024, .374)], SILV, (X(m), 0, Z(460)), 'y', pick(14, 36))
    box(-.30, .30, .222, .234, Z(826), Z(1002), DEEP, b=.003)                                      # the liner between the bars and the manifold
    at('covers', 'power board cover')
    y = .352
    main = [(X(593), Z(972)), (X(590), Z(972)), (X(514), Z(972)), (X(514), Z(998)), (X(461.5), Z(998)), (X(461.5), Z(972)), (X(400.8), Z(972)), (X(400.8), Z(1094.5)), (X(593), Z(1094.5))]
    main = main[:1] + main[2:]
    plate(round_poly(main, [.02, .02, .05, .05, .02, .02, .02, .02]), [], .225, y, BLK, 'y', .010)
    tongue = [(X(513), Z(945)), (X(463), Z(945)), (X(463), Z(995.5)), (X(513), Z(995.5))]
    plate(round_poly(tongue, [.01, .01, .05, .05]), [], .225, y + .010, BLK, 'y', .008)             # the manifold's tongue, let into it
    for a, b in ((432, 401.5), (592.5, 562)):                                                      # the two corner plates by the big screws
        box(X(a), X(b), y - .003, y + .006, Z(1053), Z(1094), BLK, r=.02, b=.006)
    for py in (418, 575):
        hole(X(py), y, Z(1044.5), .062, h=.001); screw(X(py), y - .002, Z(1044.5), .052, .012)
    for px, py, r in ((1006, 414.5, .016), (1027, 408.5, .030), (1027, 585, .030), (996, 556, .026)):
        hole(X(py), y, Z(px), r, SILV if r < .02 else GASK)
    for py in (375, 617):                                                                          # the two release latches over the bay dividers
        s = 1 if py < 496 else -1
        c = X(py + s * 5)
        box(c - .145, c + .145, .345, .365, Z(1054), Z(1087), FITB, r=.045, b=.008)
        box(c - .105, c + .035, .362, .376, Z(1060), Z(1081), FITB, r=.012, b=.006)


def spring(x0, x1, z0, z1, cols, rows, y, tabs):
    """a stamped spring over a cage or a drive: thin sheet with windows, its legs turned down at the sides"""
    w, d = (x1 - x0) / cols, (z1 - z0) / rows
    t = .026
    if tabs:
        t = .034
    holes = [rect(x0 + a * w + t / 2 + (t / 2 if a == 0 else 0), x0 + (a + 1) * w - t / 2 - (t / 2 if a == cols - 1 else 0),
                  z0 + b * d + t / 2 + (t / 2 if b == 0 else 0), z0 + (b + 1) * d - t / 2 - (t / 2 if b == rows - 1 else 0), .02 if tabs else .006) for a in range(cols) for b in range(rows)]
    plate(rect(x0, x1, z0, z1, .008), holes, y, y + .008, SPRING, 'y', pick(0, .002))
    for x in (x0, x1):
        for b in range(rows if not tabs else 2):
            zz = z0 + (b + .5) * (z1 - z0) / (rows if not tabs else 2)
            box(x - .005, x + .005, y - .05, y + .006, zz - .06, zz + .06, SPRING, b=.002)
    if tabs:                                                                                       # the small star tabs over the drives
        for a in range(cols):
            for b in range(rows + 1):
                z = z0 + b * d
                for s in (-1, 1):
                    if (b == 0 and s > 0) or (b == rows and s < 0):
                        continue
                    xx = x0 + (a + .5) * w
                    plate([(xx - .035, z), (xx + .035, z), (xx + .012, z + s * .055), (xx - .012, z + s * .055)], [], y + .001, y + .007, SPRING, 'y', 0)


def faceplate():
    C = {'left': (FX(115), FX(533.5)), 'center': (FX(537), FX(1063.5)), 'right': (FX(1067.5), FX(1485.5))}
    top, low = FY(8.5), .046
    ports = {'left': [], 'center': [], 'right': []}
    for b, xs in (('left', CAGE_X[:2]), ('right', CAGE_X[2:])):
        for y in CAGE_Y:
            ports[b].append(rect(xs[0] - .125, xs[1] + .125, y - .0590, y + .0590, .004))
        d = DRIVE_X[0 if b == 'left' else 1]
        for y in DRIVE_Y:
            ports[b].append(rect(d - .178, d + .178, y - .054, y + .054, .010))
    rj = [(FX(611.5), FY(102.5)), (FX(1025), FY(102.5))]
    ports['center'] += [rect(x - .086, x + .086, y - .062, y + .062, .004) for x, y in rj]
    ports['center'] += [rect(x - .101, x + .101, BF_PORT_Y - .052, BF_PORT_Y + .052, .004) for x in BF_PORT_X]
    usb = [(FX(978.5), FY(90.3)), (FX(978.5), FY(116))]
    ports['center'] += [rect(x - .047, x + .047, y - .019, y + .019, .019, pick(4, 8)) for x, y in usb]
    small = [(FX(883), FY(112.5), .021), (FX(914), FY(112.5), .021), (FX(672), FY(119.5), .0055), (FX(843), FY(119.5), .0055)]
    ports['center'] += [disc(x, y, r, pick(14, 24)) for x, y, r in small if HD or r > .01]
    for b, (x0, x1) in C.items():
        at('front', f'{b} bay face')
        t = .026
        u = [(x0, low), (x0 + t, low), (x0 + t, top - t), (x1 - t, top - t), (x1 - t, low), (x1, low), (x1, top), (x0, top)]
        plate(round_poly(u, [0, 0, .006, .006, 0, 0, .008, .008], pick(1, 3)), [], 4.345, FACE_Z, CH, 'z', .007)   # the frame round the bay
        plate(rect(x0 + t - .004, x1 - t + .004, low - .004, top - t + .004), ports[b], PANEL_Z - .03, PANEL_Z, CH, 'z', pick(.0, .003), n=1)
        box(x0 + .01, x1 - .01, top - .055, top - .012, 4.262, 4.348, GASK, b=.004)                 # the black gasket and steel edge behind the frame
        box(x0 + .02, x1 - .02, top - .060, top - .020, 4.240, 4.262, WALL, b=.003)
    at('front', 'bay seams')
    for x in ((C['left'][1] + C['center'][0]) / 2, (C['center'][1] + C['right'][0]) / 2):
        bare(x, (low + top) / 2, 4.43, .010, top - low - .01, .12, GASK)
    ports_and_doors(C, rj, usb, small)
    handles()


def cage_pair(xs, y, name):
    at('front', name)
    x0, x1 = xs[0] - .1215, xs[1] + .1215
    holes = [rect(x - CAGE['w'] / 2, x + CAGE['w'] / 2, y - CAGE['h'] / 2, y + CAGE['h'] / 2, .004) for x in xs]
    plate(rect(x0, x1, y - .0565, y + .0565, .004), holes, CAGE['rear'], CAGE['mouth'], CAGES, 'z', .0015, n=1)
    for x in xs:                                                                                   # inside: a dark lining, the host connector at the back
        plate(rect(x - CAGE['w'] / 2 + .0005, x + CAGE['w'] / 2 - .0005, y - CAGE['h'] / 2 + .0005, y + CAGE['h'] / 2 - .0005), [rect(x - CAGE['w'] / 2 + .004, x + CAGE['w'] / 2 - .004, y - CAGE['h'] / 2 + .004, y + CAGE['h'] / 2 - .004)],
              CAGE['rear'] + .02, CAGE['mouth'] - .030, GASK, 'z', 0)
        cbox(x, y, CAGE['rear'] + .10, .205, .080, .15, POLY, b=.004)
        for s in (-1, 1):
            bare(x, y + s * .0145, CAGE['rear'] + .185, .17, .006, .03, FITB)
        if HD:                                                                                     # spring fingers round the mouth
            for k in range(17):
                for s in (-1, 1):
                    bare(x - .096 + k * .012, y + s * .0487, CAGE['mouth'] - .049, .0085, .0018, .07, CAGES)
            for k in range(7):
                for s in (-1, 1):
                    bare(x + s * .1142, y - .036 + k * .012, CAGE['mouth'] - .049, .0018, .0085, .07, CAGES)
    cbox((x0 + x1) / 2, y - .003, CAGE['rear'] - .035, x1 - x0 - .05, .095, .09, POLY, b=.006)      # the stacked connector's body, down to the board
    if HD:                                                                                         # vents along the cage's top sheet
        for a in range(16):
            for x in xs:
                for k in range(4):
                    hole(x - .075 + k * .05, y + .0565, 3.60 + a * .045, .012, GASK, 'y', .0005)


def ports_and_doors(C, rj, usb, small):
    for b, bay in enumerate((CAGE_X[:2], CAGE_X[2:])):
        for r, y in enumerate(CAGE_Y):
            cage_pair(bay, y, f'port cages {"left" if b == 0 else "right"} {"lower" if r == 0 else "upper"}')
            at('front', 'link lights')
            for x in (bay[0] - .150, bay[1] + .150):
                for dy in (-.030, .030):
                    plate(disc(x, y + dy, .0075, pick(8, 16)), [], PANEL_Z - .004, PANEL_Z + .002, 'Tray link light', 'z', 0)
        at('front', f'cage stand {b + 1}')                                                         # carries the two cages (representative)
        for x in (bay[0] - .10, bay[1] + .10):
            box(x - .010, x + .010, .042, CAGE_Y[0] - .056, 3.50, 4.38, 'Tray chip lid', b=.002)
        for x in (bay[0] - .10, sum(bay) / 2, bay[1] + .10):
            box(x - .008, x + .008, CAGE_Y[0] + .056, CAGE_Y[1] - .056, 3.55, 4.38, 'Tray chip lid', b=.002)
        at('front', f'cage springs {b + 1}')
        y = CAGE_Y[1] + .0585
        for x in bay:                                                                              # flat cold bars on the upper cages, under white springs
            box(x - .085, x + .085, y - .001, y + .018, CAGE['rear'] + .02, 4.30, GASK, r=.01, b=.005)
            spring(x - .1165, x + .1165, Z(1378), Z(1447), 1, 2, y + .019, False)
            for s in (-1, 1):
                box(x + s * .1165 - .006, x + s * .1165 + .006, y - .012, y + .024, Z(1352), Z(1447), SPRING, b=.002)
    for b, x in enumerate(DRIVE_X):
        for r, y in enumerate(DRIVE_Y):
            at('front', f'E1.S cache drive {"left" if b == 0 else "right"} {"lower" if r == 0 else "upper"}')
            box(x - .165, x + .165, y - .046, y + .046, 3.40, 4.36, BLK, r=.01, b=.008)             # the drive body
            # the door, in two pieces either side of a fine slit, its latch end rounded back
            f = PANEL_Z + .052
            slit = x - .178 + .080
            z0 = PANEL_Z - .05
            plate(rect(x - .1735, slit - .002, y - .0495, y + .0495, .008), [], z0, f, CHD, 'z', .005)
            body = [(slit + .002, z0), (x + .160, z0), (x + .160, f - .055), (x + .150, f - .022), (x + .125, f - .005), (x + .085, f), (slit + .002, f)]
            plate(body, [], y - .0495, y + .0495, CHD, 'y', .005)
            for dx, r_ in ((.036, .0055),):
                for dy in (-.030, .030):
                    hole(x + dx, y + dy, f, r_, GASK, 'z', .0008)
            for dy in (-.040, .040):
                hole(slit, y + dy, f, .0050, GASK, 'z', .0008)
            box(x + .160, x + .1735, y - .040, y + .040, z0, PANEL_Z + .004, GASK, b=.002)           # the latch's shadowed gap
            bare(x + .167, y, PANEL_Z + .002, .008, .018, .012, CHD)
        at('front', f'drive spring {b + 1}')
        y = DRIVE_Y[1] + .047
        spring(X(264) if b else X(264 + 402.5), X(215.5) if b else X(215.5 + 402.5), Z(1342.5), Z(1406), 2, 2, y + .010, True)
    at('front', 'BlueField-4 ports')
    for x in BF_PORT_X:
        y = BF_PORT_Y
        plate(rect(x - .099, x + .099, y - .050, y + .050, .004), [rect(x - .093, x + .093, y - .044, y + .044, .003)], 3.72, 4.485, CAGES, 'z', .0025, n=1)
        plate(rect(x - .0925, x + .0925, y - .0435, y + .0435), [rect(x - .089, x + .089, y - .040, y + .040)], 3.74, 4.455, GASK, 'z', 0)
        cbox(x, y - .004, 3.84, .165, .072, .22, POLY, b=.004)
        box(x - .078, x + .078, y + .049, y + .066, 3.70, 4.24, HOSE, b=.005)                       # the cold bar on each cage, a clip across
        box(x - .100, x + .100, y + .062, y + .074, 3.90, 3.955, POLY, b=.003)
        for k in range(3):                                                                         # the riding heat sink's edge seen inside the port
            bare(x, y - .024 + k * .020, 4.30, .165, .007, .20, POLY)
    at('front', 'RJ45 ports')
    for x, y in rj:
        T = [(x - .063, y - .049), (x + .063, y - .049), (x + .063, y + .028), (x + .040, y + .028), (x + .040, y + .044), (x - .040, y + .044), (x - .040, y + .028), (x - .063, y + .028)]
        plate(rect(x - .084, x + .084, y - .060, y + .060, .006), [T], 4.20, PANEL_Z + .012, 'Tray chip lid', 'z', .003, n=1)
        bare(x, y, 4.19, .15, .11, .03, POLY)
        bare(x, y - .046, 4.31, .118, .010, .20, POLY)
        for k in range(8):
            bare(x - .0385 + k * .011, y - .025, 4.352, .0050, .034, .10, 'Tray contact silver')
        plate(rect(x - .080, x - .044, y + .032, y + .050), [], PANEL_Z + .008, PANEL_Z + .0155, 'Tray link light', 'z', 0)
        plate(rect(x + .044, x + .080, y + .032, y + .050), [], PANEL_Z + .008, PANEL_Z + .0155, 'Tray port light amber', 'z', 0)
    at('front', 'USB-C ports')
    for x, y in usb:
        plate(rect(x - .046, x + .046, y - .018, y + .018, .018, pick(4, 8)), [rect(x - .038, x + .038, y - .010, y + .010, .010, pick(4, 8))], 4.26, PANEL_Z + .008, 'Tray chip lid', 'z', .003, n=pick(1, 2))
        bare(x, y, 4.27, .07, .02, .02, POLY)
        bare(x, y, 4.35, .052, .006, .15, POLY)
    at('front', 'panel holes')
    for x, y, r in small:
        if HD or r > .01:
            plate(disc(x, y, r + .004, pick(14, 24)), [], 4.36, 4.375, GASK, 'z', 0)
        else:
            hole(x, y, PANEL_Z, r, GASK, 'z')
        if r > .01:
            plate(disc(x, y, r + .005, pick(14, 28)), [disc(x, y, r - .001, pick(14, 28))], PANEL_Z - .002, PANEL_Z + .003, CHD, 'z', pick(0, .001))
    at('front', 'buttons')
    for px in (979, 1007, 1036):
        x, y = FX(px), FY(47)
        lathe([(.024, PANEL_Z - .002), (.024, PANEL_Z + .010), (.020, PANEL_Z + .014), (.0175, PANEL_Z + .014), (.0175, PANEL_Z + .010), (.0165, PANEL_Z + .010), (.0165, PANEL_Z + .016), (.013, PANEL_Z + .019)], CHD, (x, y, 0), 'z', pick(16, 36))
    plate(disc(FX(979), FY(69), .007, pick(8, 16)), [], PANEL_Z - .003, PANEL_Z + .002, 'Tray link light', 'z', 0)
    at('front', 'pull tag')
    x, y = FX(611), FY(25.5)
    box(x - .087, x + .087, y - .017, y + .017, PANEL_Z - .02, FACE_Z + .022, SPRING, r=.008, b=.006)
    at('front', 'BlueField-4 frame')
    x0, x1, z0, z1, y = X(604), X(431.5), Z(1327.5), Z(1448), .352
    win = rect(X(547), X(450), Z(1339.5), Z(1426), .02)
    extra = [disc(X(453), Z(1438.5), .013, pick(8, 20)), disc(X(546), Z(1438.5), .013, pick(8, 20))]
    if HD:
        extra += [rect(X(577.8), X(575.8), Z(1343), Z(1352), .004), rect(X(566), X(564), Z(1418), Z(1424), .003), rect(X(590), X(588), Z(1418), Z(1424), .003)]
    plate(rect(x0, x1, z0, z1, .015), [win] + extra, y, y + .014, FRAME, 'y', .004)
    plate(ccw(inset(ccw(win), -.030)), [inset(ccw(win), -.012)], y + .012, y + .019, FRAME, 'y', .003)   # the pressed edge round its window
    box(x0 + .03, X(572), y + .012, y + .018, z0 + .06, z1 - .06, FRAME, r=.012, b=.004)             # the pressed rib along its closed side
    for x in (x0 + .006, x1 - .006):
        box(x - .006, x + .006, .10, y + .004, z0 + .02, z1 - .02, FRAME, b=.002)
    for px in (1343, 1424):
        box(x0 - .012, x0 + .01, y - .002, y + .012, Z(px) - .03, Z(px) + .03, FRAME, b=.003)
    box(x0 + .02, x1 - .02, .060, .075, z0 + .03, z1, DEEP, b=.003)                                 # the dark floor seen through the window


def handles():
    at('front', 'end posts')
    for s in (-1, 1):
        m = lambda L: [(s * x, z) for x, z in L]
        body = [(2.182, 4.345), (2.268, 4.345), (2.268, 4.500), (2.300, 4.535)] + [(2.352 + .118 * cos(t), 4.640 + .118 * sin(t)) for t in np.linspace(math.radians(-52), math.radians(205), pick(14, 40))] + [(2.200, 4.545), (2.182, 4.500)]
        plate(m(body), [], .050, FY(8), CH, 'y', .010, n=pick(2, 4))
        hook = [(2.262, 4.345), (2.330, 4.345), (2.425, 4.352), (2.440, 4.385), (2.515, 4.455), (2.522, 4.490), (2.495, 4.510), (2.470, 4.495), (2.400, 4.440), (2.372, 4.470), (2.262, 4.470)]
        plate(m(round_poly(hook, .016, pick(2, 5))), [], .046, FY(13), CH, 'y', .008, n=pick(1, 3))
        plate(rect(3.76, 4.40, .020, .415, .02), [], *sorted((s * 2.216, s * 2.262)), CH, 'x', .006)   # the bracket along the wall
        for z, y in ((3.86, .11), (3.86, .33), (4.10, .22)):
            screw(s * 2.262, y, z, .024, .012, SCS, 'x', s)
        for y0, y1 in ((.075, .150), (.300, .375)):                                                  # hinge knuckles between post and face
            cbox(s * 2.222, (y0 + y1) / 2, 4.525, .050, y1 - y0, .055, CH, b=.006, both=True)
    at('front', 'bow handles')
    for s in (-1, 1):
        bow = spline([(2.24, 4.690), (2.17, 4.662), (2.05, 4.652), (1.87, 4.655), (1.67, 4.678), (1.366, 4.737), (1.138, 4.787), (.91, 4.822), (.70, 4.832)])
        foot = [(2.352 + .118 * cos(t), 4.640 + .118 * sin(t)) for t in np.linspace(math.radians(-52), math.radians(112), pick(14, 36))]
        o = [(.028, 4.345), (2.268, 4.345), (2.268, 4.500), (2.300, 4.535)] + foot + bow + round_poly([(.70, 4.832), (.028, 4.832), (.028, 4.60)], [0, .045, 0])[1:-1]
        far = spline([(1.352, 4.565), (1.335, 4.600), (1.265, 4.645), (1.012, 4.703), (.733, 4.735), (.50, 4.741), (.33, 4.741)])
        h = round_poly([(.270, 4.512), (1.33, 4.512), (1.372, 4.535), (1.352, 4.565)], [0, .03, .02, 0])[:-1] + far + round_poly([(.33, 4.741), (.255, 4.741), (.248, 4.700), (.172, 4.655), (.172, 4.560), (.225, 4.519), (.270, 4.512)], [0, .02, .03, .06, .06, .05, 0])[1:-1]
        plate([(s * x, z) for x, z in o], [[(s * x, z) for x, z in h]], .0, .047, CH, 'y', .011, n=pick(3, 5))
    cbox(0, .026, 4.42, .054, .034, .15, SILV, b=.004)                                              # the bright catch where the two meet
    bare(0, .010, 4.44, .050, .012, .22, GASK)


def modules():
    """eight flat-top OSFP modules in the cages: nose, receptacle, black pull tab (representative; the figures show none)"""
    k = 0
    for x in CAGE_X:
        for y in CAGE_Y:
            k += 1
            at('modules', f'optical module {k}')
            z0, z1 = CAGE['rear'] + .20, 4.560
            win = [rect(x - .072, x + .072, y - .026, y + .026, .004)]
            plate(rect(x - .1115, x + .1115, y - .0465, y + .0465, .006), [], z0, z1 - .09, 'Tray module shell', 'z', .004)
            plate(rect(x - .1129, x + .1129, y - .0475, y + .0475, .008), win, z1 - .095, z1, 'Tray module shell', 'z', .005)
            plate(rect(x - .070, x + .070, y - .0245, y + .0245), [rect(x - .046, x + .046, y - .016, y + .016)], z1 - .080, z1 - .012, POLY, 'z', .002)
            bare(x, y, z1 - .055, .064, .024, .05, 'Tray ferrule')
            for s in (-1, 1):
                bare(x + s * .0975, y, z1 + .055, .010, .022, .13, 'Tray pull tab')
            plate(rect(x - .1025, x + .1025, z1 + .11, z1 + .20, .025), [rect(x - .062, x + .062, z1 + .135, z1 + .178, .018)], y - .010, y + .010, 'Tray pull tab', 'y', .005)
            if HD:
                for a in range(6):
                    bare(x - .095 + a * .038, y + .0405, z1 + .0004, .024, .005, .002, GASK)


# ------------------------------------------------------------------------------------------- what the two builds are told
def layout():
    """devices, ports, cooling, pins and flow routes, tray units. Colours, counts and speeds stay the levels' own."""
    r3 = lambda o: [r3(v) for v in o] if isinstance(o, (list, tuple, np.ndarray)) else {k: r3(v) for k, v in o.items()} if isinstance(o, dict) else round(float(o), 4) if isinstance(o, (float, np.floating)) else o
    flows, lay = {}, .127                                                                          # a route on a board runs 4 mm above it
    def add(id, layer, cls, pts, rides='base', **kw):
        flows[id] = {'layer': layer, 'cls': cls, 'rides': rides, 'pts': pts, **kw}
    yRail, yQ, yMan = Y['rail'] + .068, .312 + .092, Y['manifold'][1] + .012                       # on the hose, the coupler, the manifold's top
    yH, yV, yF, yS = Y['hose'] + .054, Y['vera'][1] + .012, Y['flatHose'][1] + .006, .300 + .044
    # power: rack busbar -> clip -> busbar under its cover -> power board -> converters -> 12 V bars -> regulators -> dies
    add('dc main', 'power', 'dc', [[0, .202, -4.72], [0, .202, -4.0], [0, .222, -3.7], [0, .222, .72]], under='busbar cover')
    for i, (x, z) in enumerate(IBC):
        s = 1 if x > 0 else -1
        add(f'dc converter {i + 1}', 'power', 'dc', [[0, .222, .70], [s * .10, PDB['y'] + .03, .76], [s * .16, PDB['y'] + .06, z], [x - .1 * s, PDB['y'] + .12, z]], under='power board cover')
        b = s * BAR12_X
        add(f'12 V trunk {i + 1}', 'power', 'bus12', [[x, PDB['y'] + .12, z - .20], [x, PDB['y'] + .03, .60], [b, .120, .46], [b, .120, GPU_Z - .60]], under='busbar cover')
        add(f'12 V to ConnectX-9 bay {i + 1}', 'power', 'bus12', [[x, PDB['y'] + .12, z + .1], [s * .62, PDB['y'] + .10, .60], [s * .78, PDB['y'] + .03, .60], [s * .98, lay, .66], [s * .98, lay, 1.60], [NIC[i][0], lay, 1.60], [NIC[i][0], lay, 1.80]])
    add('12 V to BlueField-4', 'power', 'bus12', [[0, PDB['y'] + .03, 1.30], [0, PDB['y'] + .03, 1.55], [0, lay, 1.74], [0, lay, 1.84]])
    for i, (x, z) in enumerate(GPU):
        s, near = (1 if x > 0 else -1), abs(x) < 1
        for e in (-1, 1):
            zr = z + e * .60
            a = s * BAR12_X
            end = x - s * .36
            add(f'12 V to GPU {i + 1} {"rear" if e < 0 else "front"} row', 'power', 'bus12', [[a, .120, zr + e * .055], [end, .130, zr + e * .055]] if near else [[a, .120, zr + e * .062], [end, .130, zr + e * .062]])
            for dx in (-.2, .2):
                add(f'core GPU {i + 1} {"rear" if e < 0 else "front"} {"L" if dx < 0 else "R"}', 'power', 'core', [[x + dx, .125, z + e * .54], [x + dx, .125, z + e * .38]])
    # data
    for i, (x, z) in enumerate(GPU):
        add(f'NVLink GPU {i + 1}', 'data', 'nvl', [[x, .075, z - .30], [x, .075, z - .54], [x, lay, z - .56], [x, lay, -3.49], [x, .200, -3.56], [x, .200, -3.75]])
    for i, (x, z) in enumerate(CPU):
        for g in [g for g in GPU if np.sign(g[0]) == np.sign(x)]:
            a, b = np.sign(g[0] - x) * .12, -np.sign(g[0] - x) * .24
            for o, w in ((-.02, 'up'), (.02, 'down')):
                p = [[x + a + o, .075, z - .30], [x + a + o, .075, z - .42], [x + a + o, lay, z - .43], [x + a + o, lay, z - .54], [g[0] + b + o, lay, GPU_Z + .68], [g[0] + b + o, lay, GPU_Z + .55], [g[0] + b + o, .075, GPU_Z + .53], [g[0] + b + o, .075, GPU_Z + .25]]
                add(f'C2C Vera {i + 1} GPU {GPU.index(g) + 1} {w}', 'data', 'c2c', p if w == 'up' else p[::-1])
    out = 0
    for i, lane in enumerate(CAGE_X):
        c = CPU[i // 2]; bay = 0 if i < 2 else 1
        side = -1 if i % 2 == 0 else 1
        hx = min((h for h in MID_X if np.sign(h) == np.sign(c[0]) and abs(h) > .7), key=lambda h: abs(h - (c[0] + side * .27)))
        bus = c[0] + side * .12
        chips = [k for k, q in enumerate(CX9) if np.sign(q[0]) == np.sign(lane) and np.sign(q[0] - NIC[bay][0]) == side]
        cx = CX9[chips[0]][0]
        add(f'PCIe Vera {i // 2 + 1} to ConnectX-9 pair {i + 1}', 'data', 'pcie', [[bus, .075, c[1] + .30], [bus, .075, c[1] + .40], [bus, lay, c[1] + .41], [bus, lay, c[1] + .60], [hx, lay, -.42], [hx, .145, -.30], [hx, .145, .10], [hx, lay, .24], *([] if abs(hx) > .98 else [[np.sign(hx) * 1.0, lay, .40]]), [np.sign(hx) * max(abs(hx), 1.0), lay, 1.05], [cx, lay, 1.35], [cx, lay, CX9[chips[0]][1] - .16]])
        for j, k in enumerate(chips):
            q = CX9[k]
            add(f'ConnectX-9 {k + 1} to port {i + 1} {"lower" if j == 0 else "upper"}', 'data', 'serdes', [[q[0], lay, q[1] + .16], [q[0] + side * (.21 if j == 0 else 0), lay, q[1] + .22], [q[0] + side * (.21 if j == 0 else 0), lay, 2.75], [lane + (.03 if j else -.03), lay, 3.20], [lane + (.03 if j else -.03), lay, 3.34], [lane, CAGE_Y[j], 3.44], [lane, CAGE_Y[j], 4.50]])
    add('BlueField-4 to its ports', 'data', 'serdes', [[0, lay, DPU[1] + .30], [0, lay, 2.80], [BF_PORT_X[1], lay, 3.40], [BF_PORT_X[1], BF_PORT_Y, 3.74], [BF_PORT_X[1], BF_PORT_Y, 4.48]])
    # coolant, on the skin of the hoses it runs in; every route rides the cooling layer
    c = lambda s: 'cool' if s == 'cool' else 'warm'
    x = RAIL_X
    add('inlet', 'heat', 'cool', [[-x, COUPLER_Y + .090, -4.50], [-x, COUPLER_Y + .13, -4.0], [-x, .432, -3.95], [-x, .432, Z(452)], [-x, yRail, Z(466)], [-x, yRail, Z(788)], [-x, yMan, Z(800)], [-x, yMan, -.55]], 'cold', carrier='main')
    add('outlet', 'heat', 'warm', [[x, yMan, -.15], [x, yMan, Z(800)], [x, yRail, Z(788)], [x, yRail, Z(466)], [x, .432, Z(452)], [x, .432, -3.95], [x, COUPLER_Y + .13, -4.0], [x, COUPLER_Y + .090, -4.50]], 'cold', carrier='main')
    add('manifold supply', 'heat', 'cool', [[-x, yMan, -.55], [QD_FRONT[0]['x'], yMan, -.55]], 'cold', carrier='main')
    add('manifold return', 'heat', 'warm', [[QD_FRONT[3]['x'], yMan, -.15], [x, yMan, -.15]], 'cold', carrier='main')
    for q in QD_REAR:
        i = q['chip']; o = 0 if i else 286.5; warm = q['side'] == 'warm'
        zM = -.15 if warm else -.55
        d = X(q['x'] * 0 + (313.3 if warm else 419.3) + o)
        h = X((287 if warm else 426) + o)
        ledge = .352 + .012
        p = [[q['x'], yMan, zM], [q['x'], yMan, Z(800)], [q['x'], yQ, Z(790)], [q['x'], yQ, Z(758)], [q['x'], ledge + .01, Z(750)], [q['x'], yV, Z(700)], [q['x'], yV, Z(660)], [h, yV, Z(640)], [h, yV, Z(622)], [h, yH, Z(616)], [d, yH, Z(596)], [d, yH + .004, Z(566)]]
        add(f'superchip {i + 1} {"return" if warm else "supply"}', 'heat', q['side'], p[::-1] if warm else p, 'cold', carrier=f'chip-{i}')
    for i in (0, 1):
        o = 0 if i else 286.5
        add(f'GPU loop {i + 1}', 'heat', 'warm', [[X(419.5 + o), yH, Z(545)], [X(419.5 + o), yH, Z(510)], [X(409 + o), yH, Z(500)], [X(299 + o), yH, Z(500)], [X(288 + o), yH, Z(510)], [X(288 + o), yH, Z(545)]], 'cold', carrier=f'chip-{i}')
    for q in QD_FRONT:
        i, warm = q['bay'], q['side'] == 'warm'
        o = 0 if i else 402.5
        far = X((237 if warm else 355) + o)
        zM = -.15 if warm else -.55
        k = 1 if warm else -1
        p = [[q['x'], yMan, zM], [q['x'], yMan, Z(960)], [q['x'], yQ, Z(972)], [q['x'], yQ, Z(1000)], [q['x'], yS, Z(1034)], [X((230 if warm else 362) + k * 28 + o), yS, Z(1052)], [X((230 if warm else 362) + k * 26 + o), yS, Z(1078)], [far, yS + .01, Z(1100)], [far, Y['crossbar'][1] + .012, Z(1108)], [X((255 if warm else 335) + o), Y['block'][1] + .012, Z(1130)], [X((255 if warm else 335) + o), Y['block'][1] + .012, Z(1172)]]
        add(f'ConnectX-9 bay {i + 1} {"return" if warm else "supply"}', 'heat', q['side'], p[::-1] if warm else p, 'cold', carrier=f'nic-{i}')
        if not warm:
            for n, a, b in (('drives', 257.5, 239.5), ('cage column 1', 295, 290.5), ('cage column 2', 316.5, 321.5)):
                add(f'ConnectX-9 bay {i + 1} to {n}', 'heat', 'cool', [[X(a + o), yF, Z(1222)], [X(a + o), yF, Z(1240 if n == 'drives' else 1290)], [X(b + o), yF, Z(1285 if n == 'drives' else 1330)], [X(b + o), yF, Z(1336 if n == 'drives' else 1352)]], 'cold', carrier=f'nic-{i}')
    for py, side in ((496, 'cool'), (531.5, 'warm')):
        p = [[X(py), Y['block'][1] + .012, Z(1172)], [X(py), Y['block'][1] + .012, Z(1215)], [X(py), yF, Z(1224)], [X(py), yF, Z(1324)]]
        add(f'BlueField-4 {"supply" if side == "cool" else "return"}', 'heat', side, p if side == 'cool' else p[::-1], 'cold', carrier='dpu')
    for i, (gx, gz) in enumerate(GPU):
        add(f'heat GPU {i + 1}', 'heat', 'hot', [[gx, .220, gz], [gx, .300, gz]], 'packages', role='source')
    for i, (gx, gz) in enumerate(CPU):
        add(f'heat Vera {i + 1}', 'heat', 'hot', [[gx, .215, gz], [gx, .386, gz]], 'packages', role='source')
    for i, (gx, gz) in enumerate(NIC):
        add(f'heat ConnectX-9 bay {i + 1}', 'heat', 'hot', [[gx, .130, gz], [gx, .390, gz]], 'base', role='source')
    add('heat BlueField-4', 'heat', 'hot', [[0, .215, DPU[1]], [0, .390, DPU[1]]], 'packages', role='source')
    soc = [m for m in SOCAMM_AT if m['cpu'] == 1 and m['side'] == 1 and m['k'] == 1][0]
    top = Y['manifold'][1]
    pins = {   # id: where its pin stands, what it rides, whether the cooling layer and the covers are lifted for it, a camera
        'power': {'clip': pin([0, .42, -4.0], 'base', 'seated', [1.75, 1.35, -7.0], [0, .20, -3.95], lift='covers'),
                  'ibc': pin([IBC[0][0], .30, IBC[0][1]], 'base', 'lifted', [-.62, .86, 2.05], [-.30, .13, .92]),
                  'vrm': pin([1.17, .19, GPU_Z + .60], 'base', 'lifted', [.85, .78, -.75], [1.12, .13, -2.25]),
                  'gpu': pin([1.53, .24, GPU_Z], 'packages', 'lifted', [1.28, .62, -1.55], [1.53, .16, -2.85]),
                  'grace': pin([-1.09, .24, CPU_Z], 'packages', 'lifted', [-.70, .80, .10], [-1.09, .14, -1.30]),
                  'lpddr': pin([soc['x'], .20, soc['z']], 'packages', 'lifted', [1.55, .80, -.15], [1.55, .14, -1.32]),
                  'coldplates': pin([-1.09, .42, -1.75], 'cold', 'seated', [.30, 2.35, 1.10], [-1.05, .25, -2.00]),
                  'nic': pin([NIC[1][0] + .21, .24, NIC_Z + .21], 'packages', 'lifted', [1.02, .85, 3.45], [1.53, .14, 2.12]),
                  'osfp': pin([sum(CAGE_X[2:]) / 2, .44, 4.42], 'front', 'seated', [2.35, .95, 6.30], [1.50, .20, 4.45]),
                  'nvconn': pin([1.53, .36, -3.62], 'base', 'seated', [2.70, 1.10, -6.0], [1.30, .18, -3.70], lift='covers')},
        'data': {'c2c': pin([-1.09, .19, -2.05], 'base', 'lifted', [-1.09, .95, -.10], [-1.09, .08, -2.00]),
                 'cx': 'nic', 'osfp': 'osfp', 'nvconn': 'nvconn', 'gpu': 'gpu',
                 'dpu': pin([0, .24, DPU_Z], 'packages', 'lifted', [.45, .90, 3.45], [0, .14, 2.15])},
        'heat': {'gpuheat': 'gpu', 'coldplates': 'coldplates', 'osfp': 'osfp',
                 'manifold': pin([.0, top + .05, -.30], 'cold', 'seated', [1.55, 1.95, 1.60], [.20, .28, -.35]),
                 'qd': pin([RAIL_X, .36, -4.25], 'cold', 'seated', [3.15, 1.05, -5.85], [1.95, .24, -4.10])},
    }
    glow = [{'id': f'gpu-{i}', 'at': [x, .092, z], 'size': PKG['substrate']} for i, (x, z) in enumerate(GPU)] + \
           [{'id': f'vrm-{i}-{s}', 'at': [x, .092, z + s * .60], 'size': (.82, .18)} for i, (x, z) in enumerate(GPU) for s in (-1, 1)] + \
           [{'id': f'cpu-{i}', 'at': [x, .092, z], 'size': CPU_SIZE} for i, (x, z) in enumerate(CPU)] + \
           [{'id': f'cpu-vrm-{i}-{s}', 'at': [x, .092, z + s * .47], 'size': (.58, .18)} for i, (x, z) in enumerate(CPU) for s in (-1, 1)] + \
           [{'id': f'lpddr-{m["cpu"]}-{m["side"]}-{m["k"]}-{k}', 'at': [m['x'], .141, m['z'] + pz], 'size': SOCAMM['pkg']} for m in SOCAMM_AT for k, pz in enumerate(SOCAMM['pkgZ'])] + \
           [{'id': f'cx9-{i}', 'at': [x, .092, z], 'size': (CX9_SIZE, CX9_SIZE)} for i, (x, z) in enumerate(CX9)] + [{'id': 'dpu', 'at': [0, .092, DPU_Z], 'size': (DPU_SIZE, DPU_SIZE)}] + \
           [{'id': f'ibc-{i}', 'at': [x, PDB['y'] + .004, z], 'size': (.62, .44)} for i, (x, z) in enumerate(IBC)] + \
           [{'id': f'osfp-{i}-{j}', 'at': [x, y - .05, 4.0], 'size': (.23, .9)} for i, x in enumerate(CAGE_X) for j, y in enumerate(CAGE_Y)]
    lim = np.array([[-2.6, 0, -4.85], [2.6, .46, 4.9]])
    for k, f in flows.items():
        P = np.array(f['pts'], float)
        if (P < lim[0]).any() or (P > lim[1]).any():
            FAIL.append(f'flow {k} leaves the tray')
    plates = [{'x': x, 'z': z, 'w': .85, 'd': 1.29, 'kind': 'gpu', 'y': .264} for x, z in GPU] + [{'x': x, 'z': z, 'w': 1.0, 'd': 1.45, 'kind': 'cpu', 'y': .305} for x, z in CPU] + \
             [{'x': x, 'z': z, 'w': .825, 'd': .74, 'kind': 'nic', 'y': .312} for x, z in NIC] + [{'x': 0, 'z': DPU_Z, 'w': 1.165, 'd': .74, 'kind': 'dpu', 'y': .312}]
    return r3({
        'units': 'tray units of 10 cm; x right, y up from the tray floor, z toward the front', 'written_by': 'tools/blender/rubin-tray-kit.py',
        'RUBIN_GPU': GPU, 'RUBIN_CPU': CPU, 'RUBIN_NIC': NIC, 'RUBIN_DPU': DPU, 'CX9': CX9, 'cx9Size': CX9_SIZE, 'dpuSize': DPU_SIZE,
        'RUBIN_CENTER_BAYS': {'dpu': {'x': (X(604) + X(431)) / 2, 'z': 2.75, 'w': X(431) - X(604), 'd': 2.06, 'pkg': DPU_SIZE, 'pkgX': 0, 'pkgZ': DPU_Z},
                              'management': {'x': (X(428) + X(392)) / 2, 'z': (Z(1220) + 4.26) / 2, 'w': X(392) - X(428), 'd': 4.26 - Z(1220), 'y': .235}},
        'RUBIN_SOCAMM': SOCAMM, 'RUBIN_SOCAMM_AT': SOCAMM_AT, 'RUBIN_COLD_PLATES': plates,
        'RUBIN_FRONT': {'cageX': CAGE_X, 'cageY': CAGE_Y, 'cageZ': (CAGE['rear'] + CAGE['mouth']) / 2, 'cageLen': CAGE['mouth'] - CAGE['rear'], 'cageW': CAGE['w'], 'cageH': CAGE['h'], 'mouthZ': CAGE['mouth'],
                        'moduleFaceZ': 4.560, 'fiberZ': 4.505, 'faceZ': FACE_Z, 'panelZ': PANEL_Z, 'handleZ': 4.832, 'postX': 2.52, 'driveX': DRIVE_X, 'driveY': DRIVE_Y, 'dpuPortX': BF_PORT_X, 'dpuPortY': BF_PORT_Y,
                        'rj45': [[FX(611.5), FY(102.5)], [FX(1025), FY(102.5)]], 'usbC': [[FX(978.5), FY(90.3)], [FX(978.5), FY(116)]], 'seamX': [(FX(533.5) + FX(537)) / 2, (FX(1063.5) + FX(1067.5)) / 2]},
        'RUBIN_REAR': {'connectorX': [g[0] for g in GPU], 'connectorY': .20, 'connectorZ': -3.755, 'manifoldX': [-RAIL_X, RAIL_X], 'couplerY': COUPLER_Y, 'couplerZ': -4.5, 'clipZ': Z(337), 'panRearZ': PAN_Z[0]},
        'boards': [{'x': x, 'z': (SUPER_BOARD['z0'] + SUPER_BOARD['z1']) / 2, 'w': SUPER_BOARD['w'], 'd': SUPER_BOARD['z1'] - SUPER_BOARD['z0'], 'id': f'superchip {i + 1}'} for i, x in enumerate(SUPER_X)] +
                  [{'x': s * (.885 + 2.13) / 2, 'z': (.22 + CAGE['rear'] - .02) / 2, 'w': 2.13 - .885, 'd': CAGE['rear'] - .24, 'id': f'ConnectX-9 {i + 1}'} for i, s in enumerate((-1, 1))] +
                  [{'x': (X(604) + X(431)) / 2, 'z': 2.75, 'w': X(431) - X(604), 'd': 2.06, 'id': 'BlueField-4'}, {'x': 0, 'z': (PDB['z0'] + PDB['z1']) / 2, 'w': 1.6, 'd': PDB['z1'] - PDB['z0'], 'y': PDB['y'], 'id': 'power distribution'}],
        'boardTopY': BOARD_TOP, 'ibc': IBC, 'midplane': {'z': MID_Z, 'housingX': MID_X}, 'bar12X': BAR12_X, 'quickCouplers': {'superchip': QD_REAR, 'bay': QD_FRONT}, 'heights': Y,
        'lift': {'web': .8, 'apart_m': .20}, 'pins': pins, 'flows': flows, 'powerGlow': glow})


def pin(pos, rides, state, cam, target, lift=None):
    return {'pos': pos, 'rides': rides, 'coolingLayer': state, 'covers': 'lifted' if state == 'lifted' or lift else 'seated', 'view': {'pos': cam, 'target': target}}


# ----------------------------------------------------------------------------------------------------------- the files
def material(name):
    c, metal, rough, *_ = LOOKS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if name in EMISSIVE:
        b.inputs['Emission Color'].default_value = (*EMISSIVE[name][0], 1); b.inputs['Emission Strength'].default_value = EMISSIVE[name][1]
    m.use_backface_culling = True
    return m


def mesh(name, P, N, mat):
    """triangle corners to a Blender mesh in metres, Z up, welded, with the normals worked out above"""
    P, N = P.reshape(-1, 3), N.reshape(-1, 3)
    B = np.c_[P[:, 0], -P[:, 2], P[:, 1]] * .1
    key = np.round(B / 1e-7).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    me = bpy.data.meshes.new(name)
    n = len(inv) // 3
    me.vertices.add(len(first)); me.vertices.foreach_set('co', B[first].astype(np.float32).ravel())
    me.loops.add(len(inv)); me.loops.foreach_set('vertex_index', inv.astype(np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(n, bool))
    if HD:                                                                                         # box-projected coordinates in decimetres, as the other kits carry
        a = np.abs(N).argmax(1)
        uv = np.where((a == 0)[:, None], P[:, [2, 1]], np.where((a == 1)[:, None], P[:, [0, 2]], P[:, [0, 1]]))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype(np.float32).ravel())
    me.update(calc_edges=True)
    me.normals_split_custom_set(np.c_[N[:, 0], -N[:, 2], N[:, 1]].astype(np.float32).tolist())
    me.materials.append(mat)
    return me


def write():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats, info, files = {}, {}, []
    for g, spec in GROUPS.items():
        node = bpy.data.objects.new(spec['node'], None); bpy.context.collection.objects.link(node)
        node['ifxLayer'] = {'cold': 'cooling'}.get(g, g)
        info[g] = {**spec, 'meshes': {}, 'triangles': 0, 'objs': [node]}
        for (gg, m), (P, N) in sorted(STORE.items()):
            if gg != g:
                continue
            if m not in mats:
                mats[m] = material(m)
            P, N = np.concatenate(P), np.concatenate(N)
            name = f'Blender {spec["word"]} kit {m}'
            o = bpy.data.objects.new(name, mesh(name, P, N, mats[m])); o.parent = node; o['kit'] = True; o['ifxLayer'] = node['ifxLayer']
            bpy.context.collection.objects.link(o)
            info[g]['meshes'][m] = len(P); info[g]['triangles'] += len(P); info[g]['objs'].append(o)
    if not HD:
        root = bpy.data.objects.new('IFX_BLENDER_COMPUTE', None); bpy.context.collection.objects.link(root)
        root['ifxCompute'] = json.dumps({'scene': 'tray', 'accel': 'rubin', 'units': 'm', 'fullStaticHardware': True, 'basis': 'Layout after NVIDIA\'s public DGX Vera Rubin NVL72 figures; hidden parts representative.'})
    opts = dict(export_format='GLB', export_apply=False, export_yup=True, export_extras=True, export_normals=True, export_texcoords=HD, export_animations=False, export_cameras=False, export_lights=False)
    for g in (GROUPS if HD else ['all']):
        path = OUT / (f'rubin-tray-{g}-hd.glb' if HD else 'rubin-tray-web.glb')
        for o in bpy.data.objects:
            o.select_set(True if g == 'all' else o in info[g]['objs'][1:])
        if HD:                                                                                     # the kits' form: mesh objects at the root, each named as its material
            for o in info[g]['objs'][1:]:
                o.parent = None; o.name = '#'
            for o in info[g]['objs'][1:]:
                o.name = o.data.materials[0].name; o.data.name = o.name
        bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, **opts)
        if HD:
            for o in info[g]['objs'][1:]:
                o.name = f'{g} {o.name}'
        files.append({'file': path.name, 'group': g, 'bytes': path.stat().st_size, 'triangles': sum(i['triangles'] for i in info.values()) if g == 'all' else info[g]['triangles']})
    r = lambda v: [round(float(q) / 10, 5) for q in v]
    doc = {'kit': 'rubin-tray', 'detail': DETAIL, 'accel': 'rubin', 'frame': 'metres, +Y up, the tray level\'s own frame: place at the tray root', 'files': files,
           'triangles': sum(i['triangles'] for i in info.values()),
           'groups': {g: {k: v for k, v in i.items() if k != 'objs'} for g, i in info.items()},
           'looks': {k: {'base_color_linear': list(c), 'metallic': m, 'roughness': q, 'finish': f, 'what': w} for k, (c, m, q, f, w) in LOOKS.items() if any(k == mm for _, mm in STORE)},
           'parts': [{'name': k, 'group': p['group'], 'triangles': p['triangles'], 'materials': sorted(p['materials']), 'bounds_m': {'lo': r(p['lo']), 'hi': r(p['hi'])}} for k, p in PARTS.items()],
           'failures': FAIL}
    (OUT / f'kit-{DETAIL}.json').write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8')
    (OUT / 'layout.json').write_text(json.dumps(layout(), indent=1) + '\n', encoding='utf-8')
    return doc


for part in (chassis, boards, packages, power, connectors, management, gpu_covers, vera_covers, manifold, rear_loop, bays, covers, faceplate, modules):
    part()
DOC = write()
for f in FAIL:
    print('RUBIN_TRAY_FAIL', f)
print('RUBIN_TRAY', DETAIL, DOC['triangles'], 'triangles', {g: i['triangles'] for g, i in DOC['groups'].items()}, [(f['file'], round(f['bytes'] / 1e6, 2)) for f in DOC['files']])
if FAIL:
    raise SystemExit(1)
print('RUBIN_TRAY_DONE')
