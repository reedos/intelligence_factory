"""The Vera Rubin compute tray, whole: one model for the website and the Unreal build (12/26/2026, close-up finding L4.1).

What: every piece of static hardware in the tray, drawn once here from numbers read off NVIDIA's own figures of the DGX
Vera Rubin NVL72 compute tray (docs.nvidia.com, DGX VR user guide, hardware page: front, top with the lid off, closed),
at one of two levels of detail:
  web   one GLB for the page: single-step bevels, plain screws, pin rows as strips
  hd    one GLB per take-apart group for Unreal: rounded bevels, hex sockets, contact fingers, vents, knurls, pins
        Close up (12/26/2026, "small parts") hd also has real component bodies: capacitors and resistors with end caps on solder,
        inductors with clip terminals, chips on every empty land of the painted board (kits/rubin-tray/footprints-hd.json),
        copper runs for the power, lidded ConnectX-9 and BlueField-4 packages. The web file does not change with any of it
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
  cold      all that carries coolant: black GPU covers with their hoses, Vera covers, manifold, bay plates, couplers, and the
            white springs that press the flat hoses onto the cages and drives
  covers    covers that carry none: over the busbar, the power board and the rear connectors, and the white BlueField frame
  front     the champagne face, handles, end posts, port cages, drives
  modules   eight optical modules for the cages (the figures show the cages empty: hide this node to match them)

Usage: blender -b --factory-startup --python-exit-code 1 -P tools/blender/rubin-tray-kit.py -- web|hd [out_dir]
out_dir defaults to tools/blender/kits/rubin-tray. Writes rubin-tray-web.glb or rubin-tray-<group>-hd.glb, kit-<detail>.json
(groups, looks, parts with boxes, counts) and layout.json (devices, ports, pins, flow routes: the numbers both builds read).
Ends with exit code 1 if a solid is open or inside out, two materials share a face, a part touches nothing, or a flow or pin
leaves the tray. Prints RUBIN_TRAY_DONE."""
import json, math, os, pathlib, random, sys
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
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
Y = {'gpuPlate': (.236, .272), 'vera': (.236, .380), 'hose': .320, 'rail': .300, 'manifold': (.236, .392), 'busCover': (.236, .398),
     'block': (.240, .384), 'crossbar': (.262, .342), 'bayPlate': (.236, .256), 'flatHose': (.256, .298)}

# ----------------------------------------------------------------------------------------------------------- the looks
# name: (base colour linear, metallic, roughness, finish word of kit-finish.js / M_IF_HDSurface, what it is)
LOOKS = {
    'Tray champagne': ((.355, .292, .205), .92, .40, 'Blast', 'the front face, handles and end posts: champagne anodized metal'),
    'Tray champagne door': ((.375, .312, .222), .92, .36, 'Brushed', 'the four cache-drive doors, a touch lighter'),
    'Tray cover black': ((.0078, .0080, .0084), .0, .42, 'Peel', 'satin black covers: GPU plates, Vera, manifold, busbar, power board'),
    'Tray cover black deep': ((.0060, .0061, .0064), .0, .58, 'Peel', 'lower and recessed black: bay plates, ledges, liners'),
    'Tray plate black': ((.0215, .0255, .0238), .10, .50, 'Blast', 'the cold blocks over ConnectX-9 and BlueField-4: anodized, a shade lighter'),
    'Tray hose black': ((.0085, .0086, .0089), .0, .54, 'Grain', 'hoses, elbows and flat hoses'),
    'Tray fitting black': ((.0120, .0122, .0127), .0, .32, 'Grain', 'hose blocks, elbows, latches: glossier moulding'),
    'Tray gasket black': ((.0055, .0055, .0060), .0, .82, 'none', 'gaskets, seams, holes'),
    'Tray screw black': ((.030, .031, .033), .85, .30, 'Machined', 'black-oxide screws'),
    'Tray screw steel': ((.62, .63, .64), 1.0, .34, 'Machined', 'zinc-plated screws'),
    'Tray wall steel': ((.66, .67, .68), 1.0, .30, 'Brushed', 'the bright side walls and the pan'),
    'Tray spring white': ((.80, .81, .80), .35, .36, 'none', 'cage and drive springs, bright plated'),
    'Tray frame white': ((.88, .885, .885), .05, .45, 'Blast', 'the BlueField frame'),
    'Tray coupler silver': ((.80, .81, .82), .9, .30, 'Machined', 'quick couplers and coolant couplings'),
    'Tray cage steel': ((.47, .44, .375), 1.0, .34, 'Brushed', 'port cages'),
    'Tray solder mask': ((.0070, .0110, .0100), .10, .46, 'none', 'boards: near-black green solder mask (tray-pcb.js paints this material on the site)'),
    'Tray board edge': ((.030, .052, .036), .05, .55, 'none', 'the bits of bare board the figure shows green'),
    'GPU package substrate solder mask': ((.005, .018, .014), .05, .45, 'none', 'GPU package substrate (compute-blender.js finishSubstrates)'),
    'Tray memory black': ((.021, .022, .025), .05, .44, 'none', 'moulded memory parts on the SOCAMMs, a shade lighter than the other moulded parts'),
    'Tray etch gray': ((.24, .26, .29), .20, .50, 'none', 'fine marks on package tops: outlines and pin-1 dots, no letters'),
    'Tray package top': ((.0125, .0135, .0165), .10, .42, 'none', 'the upper laminate of the ConnectX-9 and BlueField-4 packages'),
    'Tray stiffener': ((.40, .405, .41), 1.0, .38, 'Brushed', 'the metal frames round the GPU and Vera packages'),
    'Package lid, satin metal': ((.70, .665, .61), 1.0, .40, 'none', 'the one-piece lid over each Rubin GPU: pale warm silver, no lettering'),
    'Package lid mark': ((.10, .095, .088), .30, .60, 'none', 'the small dark mark in one corner of that lid'),
    'Tray package substrate': ((.0075, .0095, .0105), .10, .50, 'none', 'Vera, ConnectX-9 and BlueField-4 substrates'),
    'CoWoS-L organic redistribution interposer': ((.012, .010, .010), .10, .50, 'none', 'GPU interposer'),
    'GPU die silicon backside': ((.068, .084, .122), .35, .30, 'none', 'Rubin compute and I/O dies'),
    'Vera die silicon': ((.068, .084, .122), .60, .34, 'none', 'Vera die'),
    'HBM molded top': ((.035, .038, .045), .05, .50, 'none', 'HBM4 stacks'),
    'Tray chip lid': ((.36, .365, .37), 1.0, .36, 'Brushed', 'ConnectX-9 and BlueField-4 lids'),
    'Tray chip black': ((.013, .013, .015), .05, .48, 'none', 'moulded parts: power stages, controllers'),
    'Tray inductor': ((.055, .058, .064), .35, .50, 'none', 'inductors and transformer cores'),
    'Tray passive tan': ((.36, .30, .20), .05, .60, 'none', 'ceramic capacitors'),
    'Tray busbar copper': ((.90, .52, .36), 1.0, .30, 'Brushed', 'bare copper bars and the cold plates\' contact faces'),
    'Tray contact gold': ((.83, .61, .22), 1.0, .30, 'none', 'gold-plated contacts'),
    'Tray contact silver': ((.93, .91, .86), 1.0, .24, 'none', 'silver-plated busbar fingers'),
    'Tray connector polymer': ((.012, .012, .014), .0, .52, 'Grain', 'connector housings'),
    'Tray connector white': ((.70, .69, .64), .0, .50, 'Grain', 'white connectors on the management board'),
    'Tray connector shell': ((.075, .078, .084), .9, .42, 'Blast', 'rear connector shells, dark nickel'),
    'Tray package laminate': ((.0060, .0150, .0115), .05, .42, 'none', 'hd: substrates of the lidded ConnectX-9 and BlueField-4 packages and of the memory'),
    'Tray package lid': ((.50, .49, .465), 1.0, .38, 'none', 'hd: the nickel-plated lids of those two'),
    'Tray solder': ((.62, .63, .64), .9, .38, 'none', 'hd: solder on the lands, package balls and part terminals'),
    'Tray resistor black': ((.012, .012, .013), .0, .38, 'none', 'hd: glazed tops of chip resistors'),
    'Tray inductor composite': ((.040, .041, .044), .10, .62, 'none', 'hd: pressed powder bodies of the inductors and transformer cores'),
    'Tray capacitor can': ((.55, .555, .56), .9, .36, 'none', 'hd: aluminium cans of the polymer capacitors'),
    'Tray module shell': ((.53, .53, .52), 1.0, .38, 'Blast', 'optical module shells'),
    'Tray pull tab': ((.020, .021, .023), .0, .60, 'Grain', 'module pull tabs, black'),
    'Tray ferrule': ((.50, .45, .34), .0, .50, 'none', 'MPO ferrules'),
    'Tray button pale': ((.60, .55, .46), .30, .42, 'none', 'the three front buttons'),
    'Tray link light': ((.38, .80, .36), .0, .40, 'none', 'link lights (emissive .3)'),
    'Tray port light amber': ((.80, .32, .26), .0, .40, 'none', 'RJ45 activity lights (emissive .2)'),
}
EMISSIVE = {'Tray link light': ((.35, .9, .35), .3), 'Tray port light amber': ((.9, .32, .24), .2)}
CH, CHD, BLK, DEEP, PLATE, HOSE, FITB, GASK, SCB, SCS = ('Tray champagne', 'Tray champagne door', 'Tray cover black', 'Tray cover black deep', 'Tray plate black',
                                                        'Tray hose black', 'Tray fitting black', 'Tray gasket black', 'Tray screw black', 'Tray screw steel')
WALL, SPRING, FRAME, SILV, CAGES, PCB, EDGE = 'Tray wall steel', 'Tray spring white', 'Tray frame white', 'Tray coupler silver', 'Tray cage steel', 'Tray solder mask', 'Tray board edge'
MEM, ETCH, PTOP, STIF = 'Tray memory black', 'Tray etch gray', 'Tray package top', 'Tray stiffener'
CHIP, IND, TAN, CU, GOLD, SFING, POLY, WHT = 'Tray chip black', 'Tray inductor', 'Tray passive tan', 'Tray busbar copper', 'Tray contact gold', 'Tray contact silver', 'Tray connector polymer', 'Tray connector white'

LAMI, NLID, SOLD, RES, COMP, CAN = 'Tray package laminate', 'Tray package lid', 'Tray solder', 'Tray resistor black', 'Tray inductor composite', 'Tray capacitor can'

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
SOLIDS = []           # (group, part, material, triangle corners): for the shared-face and floating-part checks
PIPE = {}             # hose name -> (path, bend, radius or half thickness): the coolant routes follow the same centre lines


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
    SOLIDS.append((CTX['group'], CTX['part'], mat, P))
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


def hexa(x, y, a, z0, z1, c, mat):
    """a hexagon nut along z, `a` across its half flats, its corners turned to a cone at both ends (c deep)"""
    m, out = pick(5, 9), []
    for k in range(6):                                                                            # each side in m steps, so the turned corner is a curve
        p, q = (np.array([cos(pi / 3 * (k + j)), sin(pi / 3 * (k + j))]) * a / cos(pi / 6) for j in (0, 1))
        out += [p + (q - p) * j / m for j in range(m)]
    P = np.array(out); R = np.linalg.norm(P, axis=1); n = len(P); lim = a * 1.005
    cut = np.maximum(0, R - lim) / (a / cos(pi / 6) - lim) * c                                    # how far down each side the cone reaches
    U = P * np.minimum(1, lim / R)[:, None]
    V = np.concatenate([np.c_[U, np.full(n, z0)], np.c_[P, z0 + np.maximum(cut, .0008)], np.c_[P, z1 - np.maximum(cut, .0008)], np.c_[U, np.full(n, z1)], [[0, 0, z0], [0, 0, z1]]]) + (x, y, 0)
    F = []
    for r in range(3):
        for k in range(n):
            j = (k + 1) % n
            F += [(r * n + k, r * n + j, (r + 1) * n + j), (r * n + k, (r + 1) * n + j, (r + 1) * n + k)]
    for k in range(n):
        j = (k + 1) % n
        F += [(4 * n, j, k), (4 * n + 1, 3 * n + k, 3 * n + j)]
    solid(V, F, mat)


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


def strap(path, w, t, mat, bend=.25, b=.012, m=None):
    """a flat hose in space: path [(x, y, z)] down its middle, width and thickness numbers or functions of z, rounded edges"""
    P = smooth(path, bend, m or pick(6, 14))
    d = np.diff(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
    T = np.vstack([d[:1], d[:-1] + d[1:], d[-1:]]); T /= np.linalg.norm(T, axis=1)[:, None]
    f = lambda q, z: q(z) if callable(q) else q
    k = pick(1, 3)
    V = []
    for p, q in zip(P, T):
        s = np.cross(q, (0, 1, 0)); s /= np.linalg.norm(s); u = np.cross(s, q)
        hw, ht = f(w, p[2]) / 2, f(t, p[2]) / 2
        r = min(b, ht * .9)
        for cx, cy, a in ((hw - r, -ht + r, -90), (hw - r, ht - r, 0), (-hw + r, ht - r, 90), (-hw + r, -ht + r, 180)):
            for j in range(k + 1):
                g = math.radians(a + 90 * j / k)
                V.append(p + s * (cx + r * cos(g)) + u * (cy + r * sin(g)))
    n = 4 * (k + 1); F = []
    for i in range(len(P) - 1):
        for j in range(n):
            a, c = i * n + j, i * n + (j + 1) % n
            F += [(a, c, c + n), (a, c + n, a + n)]
    e = (len(P) - 1) * n
    for j in range(1, n - 1):
        F += [(0, j + 1, j), (e, e + j, e + j + 1)]
    solid(V, F, mat)


def screw(x, y, z, r=.03, h=.018, mat=SCB, axis='y', s=1):
    """a socket-head screw standing on y (or on z, axis='z'): a hexagon socket in hd, a plain recess on the web"""
    d = h * .44
    f = lambda q: q if s > 0 else -q
    if HD:
        c = (x, z) if axis == 'y' else (x, y) if axis == 'z' else (z, y)
        w = {'y': y, 'z': z, 'x': x}[axis]
        hexa = [(c[0] + r * .52 * cos(pi / 3 * k), c[1] + r * .52 * sin(pi / 3 * k)) for k in range(6)]
        plate(disc(*c, r, 24), [hexa], w, w + f(h), mat, axis, r * .14, n=2) if s > 0 else plate(disc(*c, r, 24), [hexa], w - h, w, mat, axis, r * .14, n=2)
        plate(disc(*c, r * .6, 12), [], *sorted((w + f(h * .1), w + f(h - d))), GASK, axis, 0)
    else:
        lathe([(r, 0), (r, f(h * .8)), (r * .84, f(h)), (r * .5, f(h)), (r * .5, f(h * .56))], mat, (x, y, z), axis, 10)


def standoff(x, z, y0, y1, r=.038):
    """a black post with a screw down its middle (the GPU plates' fasteners)"""
    lathe([(r, y0), (r, y1 - .008), (r - .008, y1), (r * .55, y1), (r * .55, y1 - .012)], FITB, (x, 0, z), 'y', pick(12, 32))


def hole(x, y, z, r, mat=GASK, axis='y', h=.0015):
    """a drilled hole, seen as a dark disc a hair above its face"""
    c, w = {'y': ((x, z), y), 'z': ((x, y), z), 'x': ((z, y), x)}[axis]
    plate(disc(*c, r, pick(8, 20)), [], *sorted((w - (.004 if h > 0 else -.004), w + h)), mat, axis, 0)


# ------------------------------------------------------------------------------ small parts close up (hd only, 12/26/2026)
EMPTY = []
USED = []             # what stands on the boards by plan (x0, x1, z0, z1): no part is set on another


def use(x, z, w, d, pad=.004):
    USED.append((x - w / 2 - pad, x + w / 2 + pad, z - d / 2 - pad, z + d / 2 + pad))


def free(x, z, w, d):
    return not any(x + w / 2 > a and x - w / 2 < b and z + d / 2 > c and z - d / 2 < e for a, b, c, e in USED)


def land(x, z, w, d, y):
    """solder on a land: a thin film a hair over the board, half sunk into it"""
    bare(x, y, z, w, .0024, d, SOLD)


def chip2(x, z, y, l, w, h, body=TAN, along='x'):
    """a two-terminal chip part (capacitor or resistor), l long: ceramic body, end caps, solder at both ends"""
    e = min(l * .24, .010)
    q = lambda u, v: (u, v) if along == 'x' else (v, u)
    a, b_ = q(l - e, w - .0016)
    cbox(x, y + h / 2, z, a, h - .0014, b_, body, b=min(.0016, h * .2))
    for s in (-1, 1):
        dx, dz = q(s * (l - e) / 2, 0)
        a, b_ = q(e, w)
        cbox(x + dx, y + h / 2 + .0002, z + dz, a, h + .0004, b_, SOLD, b=min(.0018, h * .2))
        dx, dz = q(s * (l / 2 + .0008), 0)
        a, b_ = q(e * .9, w * 1.12)
        land(x + dx, z + dz, a, b_, y)
    use(x, z, *q(l + e, w * 1.12))


def coil(x, z, y, w, d, h, along='z'):
    """a pressed-powder power inductor: body with a parting line, a clip terminal folded up each end, a dot at its start"""
    cbox(x, y + h * .29 + .0010, z, w, h * .54, d, COMP, r=.004, b=.0022, both=True)
    cbox(x, y + h * .77, z, w - .0016, h * .46, d - .0016, COMP, r=.005, b=.0036, both=True)
    q = lambda u, v: (u, v) if along == 'x' else (v, u)
    L, W = (w, d) if along == 'x' else (d, w)
    for s in (-1, 1):
        dx, dz = q(s * (L / 2 + .0002), 0)
        a, b_ = q(.0030, W * .52)
        cbox(x + dx, y + h * .28, z + dz, a, h * .54, b_, SOLD, b=.0008)
        dx, dz = q(s * (L / 2 + .0025), 0)
        a, b_ = q(.0085, W * .60)
        land(x + dx, z + dz, a, b_, y)
    plate(disc(x - w * .33, z - d * .33, .0030, 14), [], y + h - .001, y + h + .0006, ETCH, 'y', 0)
    use(x, z, *q(L + .014, W))


def leads(x, z, y, w, d, n, along='x', gull=True, t=.0022):
    """n leads a side on the two long sides of a body w by d (rows run along `along`)"""
    L, W = (w, d) if along == 'x' else (d, w)
    q = lambda u, v: (u, v) if along == 'x' else (v, u)
    p = L / n
    for k in range(n):
        for s in (-1, 1):
            u = -L / 2 + (k + .5) * p
            if gull:                                                                              # out of the body's side, down, and flat on the land
                for v0, v1, y0, y1 in ((-.002, .0030, .0062, .0062 + t), (.0016, .0032, .0010, .0080), (.0018, .0085, .0008, .0008 + t)):
                    dx, dz = q(u, s * (W / 2 + (v0 + v1) / 2)); a, b_ = q(p * .44, v1 - v0)
                    bare(x + dx, y + (y0 + y1) / 2, z + dz, a, y1 - y0, b_, SOLD)
            else:
                dx, dz = q(u, s * (W / 2 - .0010)); a, b_ = q(p * .5, .0040)
                bare(x + dx, y + .0016, z + dz, a, .0026, b_, SOLD)


def moulded(x, z, y, w, d, h, n=0, along='x', gull=False, mat=CHIP, top=None):
    """a moulded chip: body, pin-1 dot; n leads (or lands) a side; top: an exposed metal slug's share of it"""
    y0 = y + (.0030 if gull else .0008)
    cbox(x, y0 + (h - .0008) / 2, z, w, h - .0008, d, mat, b=min(.0018, h * .16), both=gull)
    if gull:
        cbox(x, y + .0018, z, w * .6, .0040, d * .6, mat, b=0)
    plate(disc(x - w / 2 + min(w, d) * .16, z - d / 2 + min(w, d) * .16, min(.0045, min(w, d) * .07), 14), [], y0 + h - .0014, y0 + h - .0002, ETCH, 'y', 0)
    if top:
        cbox(x + w * .04, y0 + h - .0012, z + d * .04, w * top, .0030, d * top, SOLD, b=.0004)
    if n:
        leads(x, z, y, w, d, n, along, gull)
    use(x, z, w + (.018 if gull else .002), d + (.018 if gull else .002))


def bga(x, z, y, w, d, h, mat=MEM):
    """a memory or controller package: a thin laminate on its balls, the mould over it, pin 1"""
    n = max(4, int(w / .012)); m = max(4, int(d / .012))
    for k in range(n):
        for s in (-1, 1):
            bare(x - w / 2 + (k + .5) * w / n, y + .0022, z + s * (d / 2 - .006), .0052, .0050, .0052, SOLD)
    for k in range(1, m - 1):
        for s in (-1, 1):
            bare(x + s * (w / 2 - .006), y + .0022, z - d / 2 + (k + .5) * d / m, .0052, .0050, .0052, SOLD)
    cbox(x, y + .0044 + .0018, z, w, .0036, d, LAMI, b=.0005)
    cbox(x, y + .0078 + (h - .0080) / 2, z, w - .0020, h - .0080, d - .0020, mat, b=.0016)
    plate(disc(x - w / 2 + .012, z - d / 2 + .012, .0036, 16), [], y + h - .0014, y + h + .0002, ETCH, 'y', 0)
    use(x, z, w, d)


def can(x, z, y, r, h):
    """an aluminium polymer capacitor: moulded foot with cut corners, can with its rolled groove, the dark mark on its negative side"""
    c = r * .55
    plate([(x - r - .002 + c, z - r - .002), (x + r + .002, z - r - .002), (x + r + .002, z + r + .002), (x - r - .002 + c, z + r + .002), (x - r - .002, z + r + .002 - c), (x - r - .002, z - r - .002 + c)], [], y, y + .009, CHIP, 'y', .0015)
    lathe([(r * .94, y + .008), (r, y + .012), (r, y + .018), (r * .93, y + .0205), (r * .93, y + .0225), (r, y + .025), (r, y + h - .005), (r * .93, y + h), (r * .80, y + h), (r * .79, y + h - .0012)], CAN, (x, 0, z), 'y', 44)
    a = [(r * .775 * cos(t), r * .775 * sin(t)) for t in np.linspace(math.radians(118), math.radians(242), 22)]
    plate([(x + u, z + v) for u, v in a], [], y + h - .002, y + h - .0004, GASK, 'y', 0)
    for s in (-1, 1):
        land(x + s * (r + .001), z, .012, .016, y)
    use(x, z, 2 * r + .012, 2 * r + .006)


def strip(x0, x1, z0, z1, y0, y1, b=.0012, r=.003):
    """a run of bus copper lying on a board"""
    box(x0, x1, y0, y1, z0, z1, CU, r=r, b=b)
    use((x0 + x1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(z1 - z0), .002)


def header(x, z, y, w, h, d, mat, n, rows=1, along='x'):
    """a board connector: housing with an open well, contacts standing in it"""
    q = lambda u, v: (u, v) if along == 'x' else (v, u)
    t = min(w, d) * .16
    plate(rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2, .003), [rect(x - w / 2 + t, x + w / 2 - t, z - d / 2 + t, z + d / 2 - t, .002)], y - .001, y + h, mat, 'y', .0022, n=2)
    box(x - w / 2 + t * .8, x + w / 2 - t * .8, y - .0015, y + h * .45, z - d / 2 + t * .8, z + d / 2 - t * .8, POLY if mat != POLY else FITB, b=0)
    L, W = (w, d) if along == 'x' else (d, w)
    for k in range(n):
        for r_ in range(rows):
            dx, dz = q(-L / 2 + t * 1.6 + k * (L - 3.2 * t) / max(1, n - 1), (r_ - (rows - 1) / 2) * W * .28)
            bare(x + dx, y + h * .42 + h * .16, z + dz, .0042, h * .40, .0042, GOLD)
    use(x, z, w, d)


def fill_lands():
    """a part on every empty land pattern the board's picture shows (kits/rubin-tray/footprints-hd.json, written from the
    website's own board plan, src/scenes/tray-pcb.js pcbPlan): chips on rows of leads, capacitor and resistor arrays by their letter"""
    f = pathlib.Path(__file__).resolve().parent / 'kits/rubin-tray/footprints-hd.json'
    at('base', 'board small parts')
    left = []
    for ref, x, z, w, d, n in json.loads(f.read_text(encoding='utf-8')):
        y = PDB['y'] if abs(x) < PDB['x1'] and PDB['z0'] < z < PDB['z1'] else BOARD_TOP
        if not free(x, z, w, d):
            left.append(ref); EMPTY.append([ref, x, z, w, d]); continue
        if ref[0] in 'UQ':
            moulded(x, z, y, w - .006, d * .66, .0105 if ref[0] == 'Q' else .0135, n, 'x', gull=True)
        else:
            m = max(2, min(n, int(w / .015))); p = w / m
            for k in range(m):
                chip2(x - w / 2 + (k + .5) * p, z, y, d * .92, min(p * .72, .020), min(p * .5, .0115), TAN if ref[0] == 'C' else RES, 'z')
    print('RUBIN_TRAY lands left empty beside other parts:', len(left), left)


def bay_board(i, x):
    """hd: what stands on a ConnectX-9 board: supplies behind and ahead of the four chips, a pair of signal chips, the 12 V copper"""
    s = np.sign(x)
    strip(*sorted((s * .905, s * .990)), .535, .605, .0860, .0935)                                # where the 12 V strap from the power board lands
    strip(*sorted((s * .965, s * .993)), .600, 1.577, .0860, .0925)
    strip(*sorted((s * .966, s * 2.02)), 1.553, 1.5765, .0861, .0918)
    for k in range(9):
        for zz in (1.625, 2.595):
            if k not in ((2, 4, 6) if zz < 2 else (0, 2, 4, 6, 8)):                               # the data lanes pass between them
                u = x - .42 + k * .105
                coil(u, zz, BOARD_TOP, .062, .064, .040)
                if zz > 2:
                    moulded(u, zz + .078, BOARD_TOP, .046, .050, .0085, 4, 'z', top=.55)
                for v in (-.016, .016):
                    chip2(u + v, zz + (.056 if zz < 2 else .130), BOARD_TOP, .016, .0100, .0085, along='z')
    for k in range(14):
        chip2(x - .45 + k * .069, 1.520, BOARD_TOP, .018, .0105, .0090)
    for cx in (x - .27, x + .27):                                                                 # signal-chip-sized parts toward the cages (representative)
        bga(cx, 3.05, BOARD_TOP, .13, .13, .0165, CHIP)
        for k in range(7):
            chip2(cx - .066 + k * .022, 2.945, BOARD_TOP, .014, .0085, .0075, along='z')
            chip2(cx - .066 + k * .022, 3.155, BOARD_TOP, .014, .0085, .0075, along='z')
    for cx, cz in [c for c in CX9 if np.sign(c[0]) == s]:                                          # decoupling along the chips' outer sides
        e = np.sign(cx - x)
        for k in range(8):
            chip2(cx + e * .212, cz - .13 + k * .037, BOARD_TOP, .014, .0085, .0075)


def dpu_board():
    use(*DPU, DPU_SIZE, DPU_SIZE)
    for k in range(5):
        for s in (-1, 1):
            z = 1.80 + k * .16
            bga(s * .435, z, BOARD_TOP, .10, .125, .0170)
            for e in (-.03, .03):
                chip2(s * .500, z + e, BOARD_TOP, .014, .0085, .0075, along='z')
    for k in range(12):
        if abs(-.33 + k * .06) > .02:
            chip2(-.33 + k * .06, 2.475, BOARD_TOP, .020, .0115, .0100)
    for u in (-.30, -.20, -.10, .10, .20, .30):                                                    # its supplies: inductor, power stage ahead of it
        coil(u, 2.575, BOARD_TOP, .066, .072, .042)
        moulded(u, 2.665, BOARD_TOP, .052, .060, .0085, 5, 'z', top=.55)
        for v in (-.014, .014):
            chip2(u + v, 2.720, BOARD_TOP, .018, .0110, .0095, along='z')
    strip(-.03, .03, 1.728, 1.792, .0860, .0925)


def lidded(x, z, w):
    """hd: a network chip as such parts ship: a thin laminate on its balls, one nickel-plated lid over the middle of it (a glued rim and
    a raised top), capacitors on the margin, pin 1. The name is printed on the lid (Unreal: Tools/blender_hd/rubin_tray_prints.py lids)"""
    h, y = w / 2, BOARD_TOP
    n = int(w / .0165)
    for k in range(n):                                                                            # the outer two rows of balls: all that shows
        for r_ in (0, 1):
            u, e = -h + (k + .5) * w / n, h - .0085 - r_ * w / n
            for s in (-1, 1):
                bare(x + u, y + .0034, z + s * e, .0080, .0076, .0080, SOLD)
                if abs(u) < e - .008:
                    bare(x + s * e, y + .0034, z + u, .0080, .0076, .0080, SOLD)
    box(x - h * .90, x + h * .90, y - .0005, y + .0066, z - h * .90, z + h * .90, CHIP, b=0)        # no light through under it
    box(x - h, x + h, y + .0064, y + .0200, z - h, z + h, LAMI, r=.004, b=.0010)
    t = y + .0200
    f, c = h * .845, h * .74                                                                      # the lid: rim, then the raised top
    box(x - f, x + f, t - .0010, t + .0085, z - f, z + f, NLID, r=.012, b=.0018, both=False)
    box(x - c, x + c, t + .0075, t + .0300, z - c, z + c, NLID, r=.016, b=.0042, both=False)
    g = f + .0045
    plate(rect(x - g, x + g, z - g, z + g, .014), [rect(x - f + .004, x + f - .004, z - f + .004, z + f - .004, .010)], t - .0008, t + .0012, GASK, 'y', .0004, n=1)   # the bead of glue
    m = h - (h - f) * .46
    n = int(f * 1.8 / .030)
    for k in range(n + 1):
        u = -f * .9 + k * f * 1.8 / n
        for s in (-1, 1):
            chip2(x + u, z + s * m, t, .0100, .0058, .0050)
            if abs(u) < f * .84:
                chip2(x + s * m, z + u, t, .0100, .0058, .0050, along='z')
    g = h - .0045
    plate([(x - g, z - g), (x - g + .014, z - g), (x - g, z - g + .014)], [], t - .001, t + .0008, GOLD, 'y', 0)


def power_board(y):
    """hd: the power board close up. 50 V comes down a copper strap from the busbar's end and out along the board to both converters;
    their 12 V leaves on copper at the rear for the bars, at the side for the two front bays, ahead for BlueField-4."""
    at('base', '50 V copper')
    box(-.075, .075, y - .001, .2136, .7385, .7475, CU, b=.0015)                                   # off the end of the upper bar, straight down
    strip(-.082, .082, .7470, 1.165, y - .0015, y + .0070, r=.008)
    for z in (.785, 1.135):
        screw(0, y + .0070, z, .015, .009, SCS)
    for i, (x, z) in enumerate(IBC):
        s = np.sign(x)
        at('base', f'bus converter {i + 1}')
        u = lambda a, b_: sorted((x + s * a, x + s * b_))                                          # out from the board's middle
        cbox(x, y + .0090, z, .600, .0200, .430, 'Tray chip lid', r=.012, b=.0030)                 # base plate, then the module's own board
        for a in (-.285, .285):
            for b_ in (-.200, .200):
                screw(x + a, y + .0190, z + b_, .0105, .0060, SCS)
        t = y + .0290
        cbox(x, y + .0235, z, .555, .0110, .372, PCB, b=.0015)
        # planar transformer: two ferrite halves with the windings' board between them, copper turns showing at both ends
        cbox(x, t + .0085, z, .190, .0190, .250, COMP, r=.004, b=.0030, both=True); cbox(x, t + .0350, z, .190, .0230, .250, COMP, r=.004, b=.0035, both=True)
        cbox(x, t + .0205, z, .176, .0080, .330, PCB, b=.0010)
        for e in (-1, 1):
            for k in range(4):
                cbox(x - .060 + k * .040, t + .0252, z + e * .1470, .028, .0022, .030, CU, b=.0006)
        plate(rect(x - .070, x + .070, z - .1255, z + .1255, .003), [], t + .0455, t + .0472, GASK, 'y', .0004)   # the tape round the core
        for a in (-.165, .165):                                                                    # power stages either side, bare metal tops
            for k in range(5):
                moulded(x + a, z - .140 + k * .070, t, .056, .050, .0100, 4, 'z', top=.62)
        for k in range(7):                                                                         # input capacitors on the 50 V side, output on the other
            if abs(k - 3) > 1:
                chip2(x - s * .222, z - .150 + k * .050, t, .034, .0250, .0200)
            chip2(x + s * .218, z - .150 + k * .050, t, .028, .0200, .0180)
        for e in (-1, 1):
            coil(x + s * .256, z + e * .080, t, .034, .110, .034)
        # copper: the 50 V clip onto its edge, the 12 V clips at the rear and ahead
        box(*u(-.352, -.300), y + .0062, y + .0110, z - .070, z + .070, CU, b=.0010)
        box(*u(-.3085, -.3003), y + .0064, t + .0085, z - .066, z + .066, CU, b=.0010)
        box(*u(-.3070, -.2050), t + .0035, t + .0083, z - .055, z + .055, CU, b=.0010)
        for a, b_, c in ((.045, -1, .035), (0, 1, .045)):
            zz = z + b_ * .2150
            cbox(x + s * a, (y + t + .0060) / 2, zz + b_ * .0047, 2 * c, t + .0060 - y, .0060, CU, b=.0010)
            cbox(x + s * a, t + .0035, zz - b_ * .0160, 2 * c - .002, .0050, .0430, CU, b=.0010)
        at('base', '12 V copper on the power board')
        rear = z - .2165
        strip(*sorted((s * .058, s * .500)), .490, .578, y - .0015, y + .0060)                     # to the bar beside the midline
        strip(*sorted((s * .430, s * .500)), .570, rear + .0005, y - .0016, y + .0055)
        strip(*sorted((s * .495, s * .640)), .528, .572, y - .0017, y + .0055)                     # to the front bays' outlet
        if s > 0:
            strip(.375, .465, z + .2130, 1.318, y - .0015, y + .0060)
            strip(-.028, .460, 1.292, 1.334, y - .0016, y + .0055)
            strip(-.028, .028, 1.330, 1.552, y - .0017, y + .0060)
    at('base', 'power board parts')
    for k in range(9):
        if k != 4:                                                                                 # the copper to BlueField-4 passes in the middle
            can(-.56 + k * .14, 1.42, y, .0315, .062)
    for k in range(8):
        for v in (-.020, .020):
            chip2(-.49 + k * .14 + v, 1.500, y, .022, .0130, .0110, along='z')
    for s in (-1, 1):
        cbox(s * .655, y + .020, .55, .115, .042, .090, POLY, r=.006, b=.004)                      # the 12 V outlet to a front bay, and the strap from it
        for k in (-1, 1):
            screw(s * .655, y + .041, .55 + k * .026, .012, .006, SCS)
        use(s * .655, .55, .12, .10)
        Q = [(.700, y + .012), (.780, y + .012), (.880, BOARD_TOP + .0075), (.985, BOARD_TOP + .0075), (.985, BOARD_TOP + .0035), (.879, BOARD_TOP + .0035), (.779, y + .008), (.700, y + .008)]
        plate([(s * a, b_) for a, b_ in Q], [], .538, .602, CU, 'z', .0010)
        moulded(s * .62, 1.31, y, .060, .060, .0120, 8, 'x', gull=True)
        for k in range(6):
            chip2(s * .62 - .05 + k * .020, 1.256, y, .012, .0070, .0060, along='z')
    at('base', 'BlueField-4 12 V strap')
    Q = [(1.500, y + .0100), (1.575, y + .0100), (1.700, BOARD_TOP + .0085), (1.765, BOARD_TOP + .0085), (1.765, BOARD_TOP + .0045), (1.699, BOARD_TOP + .0045), (1.574, y + .0055), (1.500, y + .0055)]
    plate(Q, [], -.024, .024, CU, 'x', .0010)
    screw(0, y + .0100, 1.525, .012, .006, SCS)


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
        face = s * (WALL_X + .0175)
        for z in (-3.2, -1.9, -.4, .8, 2.0, 3.2):
            lathe([(.045, 0), (.045, s * .008), (.03, s * .016)], WALL, (s * (WALL_X + .0165), .22, z), 'x', pick(12, 28))
        # what the closed figure's side shows: guide studs, short slots under the top edge and near the floor, pairs of small holes
        for z in (-2.55, 0.18, 2.62):
            lathe([(.034, 0), (.034, s * .006), (.022, s * .010), (.022, s * .034), (.036, s * .038), (.036, s * .050), (.030, s * .054)], SILV, (s * (WALL_X + .0165), .27, z), 'x', pick(12, 28))
        for k, z in enumerate((-3.45, -2.9, -2.2, -1.55, -.95, .45, 1.15, 1.72, 2.32, 2.95)):
            y, half = (.392, .060) if k % 2 == 0 else (.062, .045)
            plate(rect(z - half, z + half, y - .011, y + .011, .010), [], *sorted((face - s * .004, face + s * .0015)), GASK, 'x', 0)
        for z in (-3.05, -2.05, -1.25, -.15, 1.40, 1.92, 2.40, 3.05):
            for dy in (.120, .335):
                hole(face, dy, z + (.05 if dy > .2 else -.04), .013, GASK, 'x', s * .0015)
    at('base', 'bay dividers')
    for x in (X(384.5), X(607.5)):
        box(x - .018, x + .018, .037, .33, .95, 4.30, BLK, b=.004)
        box(x - .034, x + .034, .325, .345, .95, 4.30, BLK, b=.005)
        for z in (Z(1032), Z(1138), Z(1348), Z(1428)):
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
            if HD and abs(x) < 1:                                                                     # 12 V: one run of copper along the outer side of a pair of GPUs' rows
                zc, hw = z + s * (.600 + (.0665 if s > 0 else .0480)), .014 if s > 0 else .0095
                strip(*sorted((np.sign(x) * .140, np.sign(x) * (1.53 + .41))), zc - hw, zc + hw, .0860, .0925)
        for k in range(8):
            u = -.363 + k * .1037
            for s in (-1, 1):
                if not ((s < 0 and abs(u) < .1) or (s > 0 and abs(u - inner * .24) < .12)):
                    if HD:
                        chip2(x + u, z + s * .508, BOARD_TOP, .020, .0115, .0100)
                        chip2(x + u + .034, z + s * .508, BOARD_TOP, .012, .0070, .0060)
                    else:
                        bare(x + u, .096, z + s * .512, .026, .017, .014, TAN)
    for i, (x, z) in enumerate(CPU):
        at('base', f'Vera {i + 1} regulators')
        ball_field(x, z, *CPU_SIZE)
        for s in (-1, 1):
            vrm_row(x - .24, z + s * .47, 5, -s, {1, 3})
            if HD:
                e = np.sign(x); zc = z + s * .5365
                strip(*sorted((e * .78, x + e * .29)), zc - .0125, zc + .0125, .0860, .0925)          # on from the copper tab along the row
                for k in range(9):
                    if abs(k - 4) != 2:                                                               # the die links pass here
                        chip2(x - .20 + k * .05, z + s * .400, BOARD_TOP, .014, .0085, .0075)
    for i, (x, z) in enumerate(NIC):
        at('base', f'ConnectX-9 board {i + 1}')
        x0, x1 = sorted((np.sign(x) * .885, np.sign(x) * 2.13))
        box(x0, x1, .0625, BOARD_TOP, .22, CAGE['rear'] - .02, PCB, r=.03, b=.003)
        for cx, cz in [c for c in CX9 if np.sign(c[0]) == np.sign(x)]:
            use(cx, cz, CX9_SIZE, CX9_SIZE) if HD else ball_field(cx, cz, CX9_SIZE, CX9_SIZE)
        if HD:
            bay_board(i, x)
        for k in range(0 if HD else 9):                                                                        # point-of-load supplies ahead of and behind the chips
            for zz in (1.62, 2.60):
                if k not in ((2, 4, 6) if zz < 2 else (0, 2, 4, 6, 8)):                           # the data lanes to and from the chips pass between them
                    cbox(x - .42 + k * .105, .1165, zz, .08, .058, .08, IND, b=.006)
        for k in range(0 if HD else 14):
            for zz in (1.51, 2.71):
                bare(x - .45 + k * .069, .095, zz, .03, .016, .018, TAN)
        for cx in () if HD else (x - .27, x + .27):                                               # retimer-sized parts toward the cages (representative)
            cbox(cx, .10, 3.05, .17, .025, .17, CHIP, b=.004)
            for k in range(6):
                bare(cx - .1 + k * .04, .094, 2.92, .02, .013, .012, TAN)
        for px, pz in ((x0 + .06, .95), (x1 - .06, .95), (x0 + .06, 3.3), (x1 - .06, 3.3)):
            screw(px, BOARD_TOP, pz, .028, .016, SCS)
    at('base', 'BlueField-4 board')
    box(X(604), X(431), .0625, BOARD_TOP, 1.72, 3.78, PCB, r=.03, b=.003)
    if HD:
        return dpu_board()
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
        if HD:                                                                                        # an inductor, its power stage toward the chip, input capacitors between
            coil(x, z - inward * .006, BOARD_TOP, .078, .072, .048)
            moulded(x, z + inward * .056, BOARD_TOP, .050, .036, .0085, 5, 'x', top=.5)
            if k + 1 < n and k + 1 not in skip:
                for v in (-.020, .012):
                    chip2(x + .06, z + v, BOARD_TOP, .020, .0115, .0100, along='z')
            continue
        cbox(x, .1225, z, .098, .07, .09, IND, b=.009)
        bare(x, .158, z, .06, .003, .05, 'Tray chip lid')
        bare(x, .096, z + inward * .078, .06, .018, .05, CHIP)


def packages():
    P = PKG
    for i, (x, z) in enumerate(GPU):
        at('packages', f'Rubin GPU {i + 1}')
        box(x - P['substrate'][0] / 2, x + P['substrate'][0] / 2, .1125, .1675, z - P['substrate'][1] / 2, z + P['substrate'][1] / 2, 'GPU package substrate solder mask', r=.01, b=.004)
        # the package of the chip level (src/scenes/gpu-package.js): a wide metal ring on the substrate, a thin interposer, dies, I/O dies and
        # stacks on it, all ending in one plane, and the lid the part ships under: one plain satin plate that rests on the ring
        w, d = P['substrate']
        plate(rect(x - w / 2 + .010, x + w / 2 - .010, z - d / 2 + .010, z + d / 2 - .010, .016), [rect(x - w / 2 + .075, x + w / 2 - .075, z - d / 2 + .075, z + d / 2 - .075, .016)], .1675, .1935, STIF, 'y', .003)
        box(x - .405, x + .405, .1925, .2160, z - .475, z + .475, 'Package lid, satin metal', r=.016, b=.005)
        bare(x + .372, .2160, z - .442, .017, .0012, .017, 'Package lid mark')
        cbox(x, .1720, z, *(P['interposer'][0], .009, P['interposer'][1]), 'CoWoS-L organic redistribution interposer', b=.002)
        for s in (-1, 1):
            for w_, d_, dz in ((*P['die'], P['dieZ']), (*P['io'], P['ioZ'])):
                cbox(x, .1880, z + s * dz, w_, .023, d_, 'GPU die silicon backside', b=.0035)
            for hz in P['hbmZ']:
                cbox(x + s * P['hbmX'], .1885, z + hz, P['hbm'][0], .022, P['hbm'][1], 'HBM molded top', r=.004, b=.0035)
        n = pick(9, 18)
        for k in range(n):                                                                        # decoupling between the interposer and the frame
            u = -.32 + k * .64 / (n - 1)
            for s in (-1, 1):
                if s < 0 or abs(u) > .17:                                                         # the front margin's middle is kept for the etched name
                    bare(x + u, .171, z + s * .416, pick(.022, .014), .010, .012, TAN)
            for s in (-1, 1):
                bare(x + s * .352, .171, z - .30 + k * .60 / (n - 1), .012, .010, pick(.022, .014), TAN)
    for i, (x, z) in enumerate(CPU):
        at('packages', f'Vera CPU {i + 1}')
        box(x - .375, x + .375, .1125, .1675, z - .385, z + .385, 'Tray package substrate', r=.01, b=.004)
        plate(rect(x - .345, x + .345, z - .355, z + .355, .02), [rect(x - .262, x + .262, z - .272, z + .272, .015)], .1675, .197, STIF, 'y', .005)
        cbox(x, .1885, z, .44, .042, .46, 'Vera die silicon', r=.006, b=.005)
        for k in range(8):
            for s in (-1, 1):
                bare(x - .19 + k * .054, .1705, z + s * .251, .022, .008, .012, TAN)
                bare(x + s * .241, .1705, z - .19 + k * .054, .012, .008, .022, TAN)
    for i, (x, z) in enumerate(CX9):
        at('packages', f'ConnectX-9 {i + 1}')
        package(x, z, CX9_SIZE)
    at('packages', 'BlueField-4')
    package(*DPU, DPU_SIZE)
    S = SOCAMM
    for m in SOCAMM_AT:
        at('packages', f'SOCAMM {m["cpu"] + 1}-{"L" if m["side"] < 0 else "R"}{m["k"] + 1}')
        x, z = m['x'], m['z']
        cbox(x, .104, z, S['w'] - .03, .034, S['len'] - .06, POLY, b=.004)
        cbox(x, .129, z, S['w'], .02, S['len'], PCB, b=.002)
        if HD:                                                                                        # memory at its own thickness, capacitors, low screws
            for pz in S['pkgZ']:
                bga(x, z + pz, .139, S['pkg'][0] - .004, S['pkg'][1] - .006, .0150)
            for sz in S['screwZ']:
                sx = (m['side'] if sz == 0 else -m['side']) * S['screwDx']
                screw(x + sx, .139, z + sz, .017, .010, SCS)
                for a in (-.0085, .0085):
                    chip2(x - sx - .004, z + sz + a, .139, .018, .0100, .0085)
                chip2(x - sx + .020, z + sz, .139, .013, .0075, .0065, along='z')
            continue
        for pz in S['pkgZ']:
            cbox(x, .1565, z + pz, S['pkg'][0], .035, S['pkg'][1], MEM, b=.006)
            plate(disc(x - .036, z + pz + .056, .0065, pick(8, 16)), [], .173, .1752, ETCH, 'y', 0)   # pin 1
        for sz in S['screwZ']:
            sx = (m['side'] if sz == 0 else -m['side']) * S['screwDx']
            screw(x + sx, .139, z + sz, .019, .018, SCS)
            bare(x - sx, .143, z + sz, .03, .010, .024, TAN)


def package(x, z, w):
    """a network chip as the site's earlier tray drew it: a dark substrate, a smaller laminate on it with a fine outline, and a
    stepped metal lid toward one corner, off the outline's middle; the chip's name is printed in the room that leaves (prints)"""
    if HD:
        return lidded(x, z, w)
    h, t, k = w / 2, w * .425, w / .38
    box(x - h, x + h, .1125, .1500, z - h, z + h, 'Tray package substrate', r=.008, b=.003)
    box(x - t, x + t, .1500, .1720, z - t, z + t, PTOP, r=.006, b=.003)
    e = t - .020 * k
    plate(rect(x - e, x + e, z - e, z + e, .004), [rect(x - e + .0024, x + e - .0024, z - e + .0024, z + e - .0024, .002)], .1690, .1735, ETCH, 'y', 0)
    for i in range(3):                                                                            # three short rules over the name
        bare(x - e + (.017 + (.060 - .012 * i) / 2) * k, .1722, z + t * (.31 + .115 * i), (.060 - .012 * i) * k, .0025, .003, ETCH)
    lx, lz, a = x + .045 * k, z - .045 * k, .083 * k
    box(lx - a, lx + a, .1700, .1860, lz - a, lz + a, 'Tray chip lid', r=.012 * k, b=.004, both=False)   # its flange, then the raised top
    q = a - .013 * k
    box(lx - q, lx + q, .1840, .2120, lz - q, lz + q, 'Tray chip lid', r=.008 * k, b=.007, both=False)
    plate(disc(x - h + .016, z - h + .016, .006, pick(8, 16)), [], .148, .1515, ETCH, 'y', 0)      # pin 1


def power():
    at('base', 'busbar clip')
    # the clip's two black cheeks stand out behind the cover (figure px 337 to 373), silver fingers between them
    blade = [(.030, -3.95), (.030, -4.15), (.022, -4.20), (.036, -4.27), (.036, -4.35), (.013, Z(337)), (-.013, Z(337)), (-.036, -4.35), (-.036, -4.27), (-.022, -4.20), (-.030, -4.15), (-.030, -3.95)]
    for s in (-1, 1):
        for y0, y1 in ((.075, .185), (.215, .325)):
            plate(round_poly([(s * .072 + x, z) for x, z in blade], [0, .03, .03, .04, .04, .010, .010, .04, .04, .03, .03, 0], pick(1, 4)), [], y0, y1, POLY, 'y', .008)
        for y0 in (.095, .235):
            for k in range(pick(2, 4)):
                bare(s * .034, y0 + k * .070 / (pick(2, 4) - 1), -4.31, .008, pick(.030, .016), .07, SFING)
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
            box(s * .14, s * (.24 if z < -2 else .80), .0895, .098, z - .070, z + .070, CU, b=.002)
    at('base', 'power distribution board')
    box(PDB['x0'], PDB['x1'], PDB['y'] - .0175, PDB['y'], PDB['z0'], PDB['z1'], PCB, r=.03, b=.003)
    for x, z in ((-.74, .46), (.74, .46), (-.74, 1.50), (.74, 1.50)):
        lathe([(.03, .038), (.03, .084)], SCS, (x, 0, z), 'y', pick(8, 20)); screw(x, PDB['y'], z, .028, .016, SCS)
    y = PDB['y']
    if HD:
        return power_board(y)
    for i, (x, z) in enumerate(IBC):
        at('base', f'bus converter {i + 1}')
        cbox(x, y + .0140, z, .62, .030, .44, 'Tray chip lid', r=.02, b=.004)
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
        box(x0 + .006, x1 - .006, .045, .228, MID_Z - .02, MID_Z + .02, PCB, b=.003)
        box(x0, x1, .037, .062, MID_Z - .075, MID_Z + .075, BLK, b=.004)
    for i, x in enumerate(MID_X):
        at('base', f'midplane connector {i + 1}')
        for s in (-1, 1):
            z = MID_Z + s * .105
            box(x - .19, x + .19, .062, .215, z - (.087 if s > 0 else .083), z + (.083 if s > 0 else .087), POLY, r=.01, b=.007)
            if HD:                                                                                # contacts one by one in two slots, ribs along the top
                for r in range(2):
                    bare(x, .115 + r * .06, z + s * .0835, .326, .018, .004, GASK)
                    for k in range(26):
                        bare(x - .155 + k * .0124, .115 + r * .06, z + s * .0850, .0070, .0125, .0050, GOLD)
                for k in range(16):
                    bare(x - .165 + k * .022, .2155, z, .008, .005, .120, FITB)
                continue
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
    xm = (x0 + x1) / 2
    used = []                                                                                     # plan boxes of what is placed: nothing small lands on one
    def put_(x, z, w, h, d, m, b=.004, base=y):
        used.append((x - w / 2, x + w / 2, z - d / 2, z + d / 2)); cbox(x, base + h / 2, z, w, h, d, m, b=b)
    def plug(x, z, w, h, d, m, n, rows, along):
        used.append((x - w / 2, x + w / 2, z - d / 2, z + d / 2)); header(x, z, y, w, h, d, m, n, rows, along)
    if HD:
        plug(xm, Z(1226), .245, .040, .050, WHT, 20, 2, 'x'); plug(X(396.5), Z(1241), .062, .056, .150, POLY, 14, 2, 'z')
    else:
        put_(xm, Z(1226), .245, .058, .055, WHT)                                                  # white board connector across the rear
        put_(X(396.5), Z(1241), .068, .075, .150, POLY)                                           # tall black connector beside it
    put_(X(422), Z(1238.5), .060, .040, .090, CHIP)
    lathe([(.050, y), (.050, y + .020), (.044, y + .026)], SILV, (X(407.7), 0, Z(1264)), 'y', pick(14, 36))   # the round coil
    lathe([(.022, y + .025), (.022, y + .028)], POLY, (X(407.7), 0, Z(1264)), 'y', pick(10, 24))
    used.append((X(407.7) - .056, X(407.7) + .056, Z(1264) - .056, Z(1264) + .056))
    for px, w, m in ((1250.5, .070, WHT), (1261.5, .070, TAN), (1272.0, .070, WHT)):              # three tall connectors in a row along one edge
        plug(X(421.5), Z(px), .072, .034, w, m if m == WHT else POLY, 4, 2, 'x') if HD else put_(X(421.5), Z(px), .072, .046, w, m)
    plug(X(395.8), Z(1270), .034, .024, .200, WHT, 18, 1, 'z') if HD else put_(X(395.8), Z(1270), .034, .030, .200, WHT)
    put_(X(407.7), Z(1294.6), .100, .012, .100, CU, .003); cbox(X(407.7), y + .026, Z(1294.6), .078, .032, .078, CHIP, b=.006)   # controller in its copper-colored frame
    put_(X(422.5), Z(1287), .040, .050, .060, CHIP)
    # the boot drive on its carrier: a bare drive card between two bright rails, a round cell on it
    at('base', 'E1.S boot drive')
    d0, d1 = Z(1303), Z(1425)
    for xx, a, b_ in ((X(399.3), Z(1303), Z(1425)), (X(421.8), Z(1297), Z(1417))):
        n = pick(3, 5)
        for k in range(n):
            q = (b_ - a) / n
            box(xx - .024, xx + .024, y - .002, y + .052, a + k * q + .006, a + (k + 1) * q - .006, 'Tray contact silver', b=.005)
        for k in range(pick(10, 26)):                                                             # contact slots along the rail's top
            bare(xx, y + .0525, a + .03 + (b_ - a - .06) * k / (pick(10, 26) - 1), .026, .003, pick(.022, .012), POLY)
        used.append((xx - .03, xx + .03, a, b_))
    c = X(410.6)
    box(c - .052, c + .052, y + .020, y + .030, d0 + .02, d1 - .02, PCB, b=.002)
    for px in (1303, 1425):                                                                       # the card stands on its two end connectors
        cbox(c, y + .024, Z(px) + (.03 if px < 1400 else -.03), .108, .052, .050, POLY, b=.004)
    used.append((c - .056, c + .056, d0 - .02, d1 + .02))
    for px, w, h, d, m in ((1318, .080, .016, .105, CHIP), (1334, .080, .016, .105, CHIP), (1371.5, .075, .014, .085, 'Tray chip lid'), (1386, .080, .016, .105, CHIP), (1401, .080, .016, .105, CHIP)):
        cbox(c, y + .030 + h / 2 - .001, Z(px), w, h, d, m, b=.004)
    lathe([(.040, y + .029), (.040, y + .046), (.035, y + .050)], TAN, (c, 0, Z(1354)), 'y', pick(14, 36))     # the round cell
    lathe([(.030, y + .049), (.030, y + .0525)], SILV, (c, 0, Z(1354)), 'y', pick(12, 32))
    for k in range(pick(6, 12)):
        for e in (-1, 1):
            bare(c + e * .044, y + .034, Z(1342) + k * .20 / (pick(6, 12) - 1), .008, .010, pick(.014, .009), TAN)
    at('base', 'system management parts')
    lathe([(.040, y - .002), (.040, y + .012), (.034, y + .014)], CU, (X(410), 0, Z(1433.5)), 'y', pick(14, 36))
    lathe([(.030, y + .013), (.030, y + .040), (.026, y + .044)], CHIP, (X(410), 0, Z(1433.5)), 'y', pick(14, 36))
    used.append((X(410) - .045, X(410) + .045, Z(1433.5) - .045, Z(1433.5) + .045))
    put_(X(399.5), Z(1433.5), .044, .050, .085, WHT); put_(X(421), Z(1430), .050, .042, .120, POLY)
    # small parts on a grid, one to a cell, in rows; heights in steps so no two neighbours' tops are level
    cx, cz = pick((.030, .036), (.0215, .024))
    nx, nz = int((x1 - x0 - .024) / cx), int((z1 - z0 - .05) / cz)
    for a in range(nx):
        for b_ in range(nz):
            px, pz = x0 + .012 + (a + .5) * cx, z0 + .025 + (b_ + .5) * cz
            w, d = cx * (.42 + .34 * rnd.random()), cz * (.42 + .34 * rnd.random())
            m = rnd.choice((TAN, WHT, 'Tray contact silver', CHIP, 'Tray chip lid', TAN, WHT))
            if rnd.random() < .10 or any(px + w / 2 > u0 - .002 and px - w / 2 < u1 + .002 and pz + d / 2 > v0 - .002 and pz - d / 2 < v1 + .002 for u0, u1, v0, v1 in used):
                continue
            h = .010 + .002 * ((a * 3 + b_ * 5) % 7)
            if HD:                                                                                    # the same spots, each a real small part
                al = 'x' if rnd.random() < .5 else 'z'
                if m in (CHIP, 'Tray chip lid'):
                    moulded(px, pz, y, .0175, .0165, .0075, 3, al)
                else:
                    chip2(px, pz, y, .0150, .0090, .0080, TAN if m in (TAN, WHT) else RES, al)
                continue
            bare(px, y + h / 2 - .001, pz, w, h + .002, d, m)


def hose_block(px, py, w=.184, d=.212, y0=.262, y1=.396, r=.022):
    x, z = X(py), Z(px)
    box(x - w / 2, x + w / 2, y0, y1, z - d / 2, z + d / 2, FITB, r=r, b=.012)


def collar(x, y, z, r, w, axis, mat=HOSE):
    lathe([(r - .006, -w / 2), (r, -w / 2 + .008), (r, w / 2 - .008), (r - .006, w / 2)], mat, (x, y, z), axis, pick(12, 32))


def gpu_covers():
    yh, r = Y['hose'], .057
    for i, cx in enumerate(SUPER_X):
        at('cold', f'GPU covers {i + 1}')
        o = 0 if i else 286.5                                                                     # the second superchip is the same assembly, moved over
        P = lambda px, py: (X(py + o), yh, Z(px))
        # copper contact faces, one a GPU
        for gx, gz in [g for g in GPU if np.sign(g[0]) == np.sign(cx)]:
            box(gx - .33, gx + .33, .2190, .245, gz - .42, gz + .42, CU, r=.03, b=.004)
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
        # the bow hose with its upright elbow; the small return block joined to the block beside it; the three straight runs' blocks
        x, zb, zn = X(287.8 + o), Z(543.1), Z(570.3) - .092
        plate([(x - .092, zb), (x + .092, zb)] + [(x + .092 * cos(t), zn + .092 * sin(t)) for t in np.linspace(0, pi, pick(9, 19))], [], .262, .398, FITB, 'y', .014)
        for py in (339.8, 366.9, 419.2):
            hose_block(557.2, py + o)
        hose_block(557.2, 313.2 + o, .137, .147)
        tube([P(557.2, 318), P(557.2, 332)], .044, FITB, 0, pick(10, 24))
        for name, path, bend, sleeves in (('loop', [P(548, 287.8), P(499.4, 287.8), P(499.4, 419.2), P(548, 419.2)], .29, ((536, 287.8), (536, 419.2))),
                                          ('return a', [P(562, 313.2), P(592, 313.2), P(612, 300.5), P(634, 286)], .28, ((575, 313.2),)),
                                          ('return b', [P(562, 339.8), P(634, 339.8)], 0, ((579, 339.8),)),
                                          ('return c', [P(562, 366.9), P(634, 366.9)], 0, ((579, 366.9),)),
                                          ('supply', [P(562, 419.2), P(592, 419.2), P(612, 422.5), P(634, 429)], .30, ((579, 419.2),))):
            PIPE[f'{name} {i}'] = (path, bend, r)
            tube(path, r, HOSE, bend, m=pick(8, 18))
            for px, py in sleeves:                                                                # the hose end's own sleeve: hardly wider than the hose
                x, y, z = P(px, py); collar(x, y, z, r + .006, .125, 'z')


def vera_covers():
    y0, y1 = Y['vera']
    for i, (cx, cz) in enumerate(CPU):
        at('cold', f'Vera cover {i + 1}')
        o = 0 if i else 286.5
        q = lambda px, py: (X(py + o), Z(px))
        box(cx - .30, cx + .30, .2125, .260, cz - .31, cz + .31, CU, r=.03, b=.004)
        T = [q(620.5, 468), q(620.5, 238), q(696.5, 238), q(696.5, 287.5), q(838, 287.5), q(838, 420), q(696.5, 420), q(696.5, 468)]
        plate(round_poly(T, [.08, .08, .10, .024, .024, .024, .024, .10]), [], y0 + .02, y1, BLK, 'y', .012)
        x0, z0 = q(657, 418.5); x1, z1 = q(832, 289)
        box(x0, x1, y1 - .004, y1 + .006, z0, z1, BLK, r=.045, b=.005)                             # the raised flat panel over the CPU
        for py in (249, 457.3):
            hole(*np.insert(q(685, py), 1, y1), .050, h=.001); screw(q(685, py)[0], y1 - .003, q(685, py)[1], .042, .008)
        # the ledges over the SOCAMM rows either side, three holes each, and the thin rails outside them
        for a, b_, rail in ((261.5, 288.3, (245, 258.5)), (419.4, 448.5, (451, 460))):
            xa, za = q(698.5, b_); xb, zb = q(760, a)
            box(xa, xb, y0 + .02, .352, za, zb, BLK, r=.012, b=.008)
            for px in (716.7, 728, 739.3):
                hole((xa + xb) / 2, .352, Z(px), .013 if px == 728 else .018)
            xa, za = q(697, max(b_, rail[1])); xb, zb = q(763, min(a, rail[0]))
            box(xa, xb, y0 + .016, y0 + .030, za, zb, DEEP, b=.003)                                # the web both stand on
            xa, za = q(698.5, rail[1]); xb, zb = q(762, rail[0])
            box(xa, xb, y0 + .02, .300, za, zb, DEEP, r=.012, b=.006)
            for px in (709, 734, 753):
                screw((xa + xb) / 2, .300, Z(px), .016, .008)
        # the sliver of board that shows at the cover's front edge
        # (it rides the cover, so it never hangs over the board when the cover lifts)
        at('cold', f'Vera cover edge strip {i + 1}')
        xa, za = q(832.5, 419); xb, zb = q(840.5, 289)
        box(xa, xb, .30, .312, za, zb, EDGE, b=.002)
        for k, py in enumerate((341, 365.5, 384)):
            x, z = q(838, py)
            cbox(x, .320, z, .032, .016, .022, WHT, b=.003)
        for k in range(pick(5, 14)):
            bare(xa + .12 + k * (xb - xa - .24) / (pick(5, 14) - 1), .316, za + .02, .022, .008, .014, TAN)


def quick(x, z, s, y=.312):
    """a quick coupler between hose and manifold: one plain silver sleeve with a lip, as the figure's; s: the way its hose side points"""
    prof = [(.060, -.122), (.076, -.119), (.082, -.112), (.082, -.060), (.0895, -.052), (.0895, .082), (.0945, .090), (.0945, .110), (.088, .118), (.060, .120)]
    if HD:
        prof = prof[:5] + [(.0895, -.030), (.0885, -.028), (.0885, -.024), (.0895, -.022)] + prof[5:]   # one fine line round the sleeve
    lathe([(r, h * s) for r, h in prof][::1 if s > 0 else -1], SILV, (x, y, z), 'z', pick(32, 56))


def manifold():
    at('cold', 'internal manifold')
    y0, y1 = Y['manifold']
    L = [(788.5, 206.8), (969, 206.8), (969, 240), (941.7, 240), (941.7, 351.5), (969.5, 351.5), (969.5, 421), (941.7, 421)]
    L += [(941.7, 572), (969.5, 572), (969.5, 641.5), (941.7, 641.5), (941.7, 753), (969, 753), (969, 786.2), (788.5, 786.2)]
    L += [(788.5, 706.5), (841.5, 706.5), (841.5, 574), (788.5, 574), (788.5, 528.5), (841.5, 528.5), (841.5, 465), (788.5, 465), (788.5, 420.5), (841.5, 420.5), (841.5, 287.2), (788.5, 287.2)]
    out = [(max(-2.165, min(2.165, X(py))), Z(px)) for px, py in L]
    plate(round_poly(out, .012, pick(1, 4)), [], y0, y1, BLK, 'y', .011)
    box(X(643), X(350), y1 - .004, y1 + .007, Z(844), Z(937.5), BLK, r=.045, b=.005)               # the raised panel at its middle
    # the ledge down to the power board, its tab in one piece with it (the power board cover is cut out round the tab)
    ledge = [(572, 940), (572, 970.5), (501.5, 970.5), (501.5, 998), (461.7, 998), (461.7, 970.5), (421, 970.5), (421, 940)]
    plate(round_poly([(X(py), Z(px)) for py, px in ledge], [0, .02, .05, .05, .05, .05, .02, 0]), [], .240, .352, BLK, 'y', .006)
    for py, e in ((421.8, -1), (571.2, 1)):                                                       # the two half-round pads at its ends
        plate([(X(py) + e * .076 * cos(t), Z(957) + .076 * sin(t)) for t in np.linspace(-pi / 2, pi / 2, pick(9, 19))], [], .349, .356, DEEP, 'y', .003)
    box(X(555), X(506), .345, .357, Z(941), Z(951.5), BLK, r=.006, b=.003)
    for a, b_ in ((380.3, 371), (622, 612.7)):                                                    # the small plate beside each middle coupler
        box(X(a), X(b_), .245, .385, Z(966), Z(997), BLK, r=.006, b=.005)
    for px in (848.5, 933):
        hole(0, y1 + .007, Z(px), .036, h=.001); screw(0, y1 + .005, Z(px), .030, .008)
    for py0 in (215.3, 374.6, 384.0, 392.6, 600.6, 609.0, 618.6, 777.5):                          # the bolt pairs along its front tabs, six round each bay divider
        for px in (954, 965):
            hole(X(py0), y1, Z(px), .019)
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
        # (read off the figure's own corner: a plain nose, a rounded locking bead between two grooves, a hexagon with its corners
        # turned off, two flange steps). The bore is open: a black well with the valve's face in it.
        lathe([(0, -4.415), (.046, -4.415), (.046, -4.492), (.054, -4.500), (.076, -4.500), (.084, -4.496), (.088, -4.486), (.088, -4.398), (.081, -4.394), (.081, -4.372), (.088, -4.368), (.088, -4.246), (.085, -4.240), (.085, -4.226),
               (.091, -4.221), (.100, -4.211), (.106, -4.198), (.1075, -4.186), (.106, -4.174), (.100, -4.161), (.091, -4.151), (.084, -4.148), (.084, -4.132), (.098, -4.129), (.101, -4.124), (.101, -4.112)], SILV, (x, y, 0), 'z', pick(48, 80))
        hexa(x, y, .128, -4.116, -4.034, .013, SILV)
        lathe([(.127, -4.038), (.131, -4.034), (.131, -4.014), (.139, -4.010), (.139, -3.985)], SILV, (x, y, 0), 'z', pick(48, 80))
        lathe([(.0455, -4.4152), (.0455, -4.4185), (.031, -4.4185)], GASK, (x, y, 0), 'z', pick(32, 48))
        lathe([(.030, -4.417), (.030, -4.432), (.024, -4.438), (.010, -4.438), (.007, -4.434)][::-1], SILV, (x, y, 0), 'z', pick(28, 48))
        lathe([(.080, -4.397), (.0872, -4.392), (.0872, -4.376), (.080, -4.369)], GASK, (x, y, 0), 'z', pick(48, 80))
        x0, x1 = sorted((s * 1.862, s * 2.168))
        box(x0, x1, .045, .420, -3.99, Z(452), BLK, r=.02, b=.016)                                 # the black corner block
        for dy in (.10, .355):
            screw(s * 1.90, dy, -3.99, .022, .012, SCB, 'z', -1)
        lathe([(.070, Z(452) - .01), (.078, Z(454)), (.078, Z(460)), (.066, Z(463))], SILV, (x, Y['rail'], 0), 'z', pick(32, 48))
        at('cold', f'{name} hose')
        yR = Y['rail']
        tube([(x, yR, Z(460)), (x, yR, Z(640)), (x + s * .012, yR + .004, Z(690)), (x + s * .012, yR + .004, Z(792))], .068, HOSE, .5, pick(14, 36))
        collar(x, yR, Z(545), .079, .42, 'z')


def flat_y(z, z0, z1, a, b):
    """a height or width that goes from a to b between z0 and z1"""
    t = min(1, max(0, (z - z0) / (z1 - z0)))
    return a + (b - a) * t * t * (3 - 2 * t)


def bays():
    fy, ft = (Y['flatHose'][0] + Y['flatHose'][1]) / 2, Y['flatHose'][1] - Y['flatHose'][0]
    for i, s in enumerate((-1, 1)):
        at('cold', f'ConnectX-9 bay plate {i + 1}')
        o = 0 if s > 0 else 402.5                                                                  # the second bay is the same, moved over (py 209 -> 611.5)
        q = lambda px, py: (X(py + o), Z(px))
        y0, y1 = Y['bayPlate']
        for cx, cz in [c for c in CX9 if np.sign(c[0]) == s]:
            box(cx - .15, cx + .15, pick(.216, .1385), .242, cz - .15, cz + .15, CU, r=.02, b=.004)      # hd: down to its lower lid
        # the black plate over the board, open round the edge connector, the cages and the two couplers
        a = [q(1003, 378), q(1003, 345), q(991, 345), q(991, 336), q(991, 253), q(991, 246), q(1003, 246), q(1003, 213), q(1340, 213), q(1340, 268), q(1346, 268), q(1346, 378)]
        plate(round_poly(a, .02, pick(1, 3)), [], y0, y1, DEEP, 'y', .005)
        x0, z0 = q(992, 334); x1, z1 = q(1096, 253)
        box(x0, x1, y1 - .003, .268, z0, z1, BLK, r=.05, b=.005)                                   # the flat raised plate behind the crossbar: the U hoses pass over it
        hole(X(295.5 + o), .268, Z(1018), .020)
        for py in (249.5, 341):
            hole(X(py + o), y1, Z(1061), .010)
        # crossbar with its two captive screws, notched round the cold block
        cb = [q(1098, 381), q(1098, 209), q(1145, 209), q(1145, 240), q(1123.5, 240), q(1123.5, 350.5), q(1145, 350.5), q(1145, 381)]
        plate(round_poly(cb, [.07, .07, .07, .024, .03, .03, .024, .07]), [], Y['crossbar'][0], Y['crossbar'][1], BLK, 'y', .012)
        for py in (219.5, 370.5):
            x, z = q(1108.5, py); hole(x, Y['crossbar'][1], z, .056, h=.001); screw(x, Y['crossbar'][1] - .003, z, .046, .010)
        for py in (215, 375):                                                                      # its feet, down to the plate
            x, z = q(1120, py); cbox(x, .259, z, .05, .012, .20, BLK, b=.002)
        at('cold', f'ConnectX-9 cold block {i + 1}')
        x0, z0 = q(1125, 349.3); x1, z1 = q(1219, 240.7)
        box(x0, x1, Y['block'][0], Y['block'][1], z0, z1, PLATE, r=.012, b=.010)
        box(q(0, 337)[0], q(0, 252)[0], .254, .266, z1 - .02, Z(1258), BLK, r=.02, b=.005)          # the flat manifold step ahead of it
        # flat hoses: to the drives, and one to each cage column. They climb onto the drives and the upper cages and end there, under the springs
        at('cold', f'ConnectX-9 bay hoses {i + 1}')
        for name, pts, top, w1 in (('drives', [(1212, 271.4), (1231, 271.4), (1290, 239.5), (1313, 239.5), (1335, 239.5), (1438, 239.5)], .3885, .150),
                                   ('cages a', [(1212, 294.0), (1285, 294.0), (1322, 291.1), (1328, 291.1), (1345, 291.1), (1438, 291.1)], .4040, .178),
                                   ('cages b', [(1212, 316.3), (1285, 316.3), (1322, 321.5), (1328, 321.5), (1345, 321.5), (1438, 321.5)], .4040, .178)):
            path = [(X(py + o), fy if k < 4 else top, Z(px)) for k, (px, py) in enumerate(pts)]
            za, zb = path[3][2], path[4][2]
            thick = lambda z, za=za, zb=zb: flat_y(z, za, zb, ft, .016)
            PIPE[f'{name} {i}'] = (path, .30, thick)
            strap(path, lambda z, w1=w1: flat_y(z, Z(1285), Z(1345), .152, w1), thick, HOSE, .30)
        # the bypass hose: along the block's side, round, and into the port on its front face
        yh = .298
        x = X(363.5 + o)
        PIPE[f'bypass {i}'] = ([(x, yh, Z(1140)), (x, yh, Z(1235.5)), (X(331 + o), yh, Z(1235.5))], .13, .036)
        tube(PIPE[f'bypass {i}'][0], .036, HOSE, .13)
        collar(x, yh, Z(1181), .0405, .40, 'z')
        box(X(336.8 + o), X(327.4 + o), .252, .345, z1 - .02, Z(1251), FITB, r=.012, b=.010)
        # quick couplers -> solid latch blocks -> the U hoses, out of each block's side, round and up to the crossbar
        for name, qp, side, pts in (('return', 230, 1, [(1044.3, 232), (1044.3, 267.5), (1073, 267.5), (1100, 234)]), ('supply', 362, -1, [(1044.3, 358), (1044.3, 323.5), (1072, 323.5), (1100, 352)])):
            path = [(X(py + o), .300, Z(px)) for px, py in pts]
            PIPE[f'bay {name} {i}'] = (path, .13, .040)
            tube(path, .040, HOSE, .13, m=pick(8, 18))
            c = X((225.8 if side > 0 else 364.2) + o)
            box(c - .102, c + .102, .250, .392, Z(998.5), Z(1037), FITB, r=.012, b=.010)
            box(c - .102, c + .102, .250, .372, Z(1036), Z(1073), FITB, r=.012, b=.010)
            tube([(c - .078, .388, Z(1036)), (c - .078, .398, Z(1023.5)), (c + .078, .398, Z(1023.5)), (c + .078, .388, Z(1036))], .0085, SCB, .035, pick(8, 16))   # the latch: a wire bail over the block
            box(c - .030, c + .030, .388, .397, Z(1026), Z(1034), FITB, r=.008, b=.003)
        if s > 0:                                                                                  # the thumb latch on it, at the wall (in the other bay the power board's release latch lies there)
            x, z = q(1070, 222.5)
            plate(rect(x - .050, x + .050, z - .130, z + .130, .050), [], .368, .386, FITB, 'y', .008)
            plate(rect(x - .032, x + .032, z - .110, z + .110, .032), [], .383, .390, SCB, 'y', .004)
        for px, py in ((1272, 222.7), (1272, 367)):
            hole(X(py + o), y1, Z(px), .013)
        # white springs over the drives and over each cage, black sheet under them
        at('cold', f'cage springs {i + 1}')
        bay = CAGE_X[2:] if s > 0 else CAGE_X[:2]
        for k, x in enumerate(bay):
            box(x - .112, x + .112, CAGE_Y[1] + .055, CAGE_Y[1] + .0590, Z(1346), 4.225, POLY, b=.001)
            cage_spring(x, .4118, k)
        at('cold', f'drive spring {i + 1}')
        drive_spring(X(239.4 + o), .3985)
    at('cold', 'BlueField-4 bay plate')
    a = [(X(604), Z(1099)), (X(389.5), Z(1099)), (X(389.5), Z(1190)), (X(430.5), Z(1190)), (X(430.5), Z(1335)), (X(604), Z(1335))]
    plate(round_poly(a, .02, pick(1, 3)), [], *Y['bayPlate'], DEEP, 'y', .005)
    box(-.24, .24, pick(.216, .1385), .242, DPU[1] - .24, DPU[1] + .24, CU, r=.02, b=.004)
    cb = [(X(606), Z(1098)), (X(387.5), Z(1098)), (X(387.5), Z(1145)), (X(419), Z(1145)), (X(419), Z(1123.5)), (X(574), Z(1123.5)), (X(574), Z(1145)), (X(606), Z(1145))]
    plate(round_poly(cb, [.07, .07, .07, .024, .03, .03, .024, .07]), [], *Y['crossbar'], BLK, 'y', .012)
    for py in (398.5, 595):
        hole(X(py), Y['crossbar'][1], Z(1108.5), .056, h=.001); screw(X(py), Y['crossbar'][1] - .003, Z(1108.5), .046, .010)
        cbox(X(py), .259, Z(1122), .05, .012, .20, BLK, b=.002)
    at('cold', 'BlueField-4 cold block')
    box(X(573.5), X(420), Y['block'][0], Y['block'][1], Z(1125), Z(1219), PLATE, r=.012, b=.010)
    at('cold', 'BlueField-4 bay hoses')
    for py in (496.5, 531.7):                                                                      # from the manifold's ledge, under the power board cover (our reading: the figure hides this run)
        strap([(X(py), fy, Z(955)), (X(py), fy, Z(1130))], .098, ft, HOSE)
    for name, py in (('dpu return', 496.5), ('dpu supply', 531.7)):                                 # on under the frame, down onto the two port cages, joined at their front end
        path = [(X(py), fy, Z(1212)), (X(py), fy, Z(1342)), (X(py), BF_PORT_Y + .0575, Z(1372)), (X(py), BF_PORT_Y + .0575, Z(1436))]
        thick = lambda z: flat_y(z, Z(1342), Z(1374), ft, .016)
        PIPE[name] = (path, .10, thick)
        strap(path, .098, thick, HOSE, .10)
    box(X(531.7) - .049, X(496.5) + .049, BF_PORT_Y + .0484, BF_PORT_Y + .0700, Z(1429), Z(1441), FITB, r=.010, b=.005)
    for py in (496.5, 531.7):                                                                      # the cross strap over each cage
        box(X(py) - .094, X(py) + .094, BF_PORT_Y + .0640, BF_PORT_Y + .0740, Z(1399), Z(1404.5), POLY, b=.003)
        for e in (-1, 1):
            box(X(py) + e * .094 - .005, X(py) + e * .094 + .005, BF_PORT_Y + .049, BF_PORT_Y + .0735, Z(1399.4), Z(1404.1), POLY, b=.002)
    strap([(X(559), fy, Z(1212)), (X(559), fy, Z(1338))], .094, ft, HOSE)                           # the third flat run, in under the frame's closed side
    box(X(566), X(552), .252, .300, Z(1336), Z(1345), FITB, r=.01, b=.006)
    box(X(550), X(505), .253, .270, Z(1216), Z(1271), BLK, r=.04, b=.006)
    tube([(X(583), .298, Z(1140)), (X(583), .298, Z(1152)), (X(593), .298, Z(1163)), (X(593), .298, Z(1252))], .036, HOSE, .11)
    cbox(X(592.4), .295, Z(1251), .11, .086, .09, FITB, r=.015, b=.008)
    cbox(X(592.4), .305, Z(1257.5), .06, .05, .06, WHT, r=.01, b=.005)
    box(X(482), X(448), .253, .285, Z(1290), Z(1333), BLK, r=.02, b=.007)                          # the plain raised pocket by the frame
    screw(X(464.7), .256, Z(1286.5), .018, .010)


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
        lathe([(.034, .372), (.034, .3915), (.024, .3915), (.024, .380)], SILV, (X(m), 0, Z(460)), 'y', pick(14, 36))
    box(-.30, .30, .222, .234, Z(826), Z(1002), DEEP, b=.003)                                      # the liner between the bars and the manifold
    at('covers', 'power board cover')
    y = .352
    main = [(593, 972), (502.8, 972), (502.8, 999.5), (460.4, 999.5), (460.4, 972), (400.2, 972), (400.2, 1096), (593, 1096)]
    plate(round_poly([(X(py), Z(px)) for py, px in main], [.02, .05, .05, .05, .05, .02, .02, .02]), [], .225, y, BLK, 'y', .008)
    # the stepped bracket down each side, out to the bay divider, its corner plate over the cover and its release latch over the divider
    for br, pad in (([(389.4, 971), (401.0, 971), (401.0, 1043.6), (432, 1043.6), (432, 1090), (389.4, 1090)], (359.5, 392)), ([(603.4, 971), (591.8, 971), (591.8, 1043.6), (561, 1043.6), (561, 1090), (603.4, 1090)], (600.5, 633.5))):
        plate(round_poly([(X(py), Z(px)) for py, px in br], [.01, .01, .006, .02, .02, .01]), [], .225, y + .006, BLK, 'y', .005)
        a, b_ = X(pad[1]), X(pad[0])
        box(a, b_, .340, .372, Z(1053.5), Z(1088), FITB, r=.045, b=.008)
        box(a + .045, b_ - .045, .368, .380, Z(1060), Z(1081.5), FITB, r=.012, b=.005)
    for py in (418, 575):
        hole(X(py), y + .006, Z(1043.6), .060, h=.001); screw(X(py), y + .004, Z(1043.6), .050, .012)
    for px, py, r, m in ((1006, 414.5, .015, SILV), (1027, 408.0, .028, GASK), (1027, 585.4, .028, GASK), (996, 556, .026, GASK), (1015.5, 575.3, .014, GASK)):
        hole(X(py), y, Z(px), r, m)


def cage_spring(x, y, k):
    """the stamped spring over one upper cage: three cross bars, a pair of pointed fingers off each end of every bar, legs down the bay's outer side"""
    t = .008
    for px in (1381.2, 1410, 1439.0):
        z = Z(px)
        a, b_ = x - (.1145 if k == 0 else .1195), x + (.1195 if k == 0 else .1145)                # the two cages' bars run on into one another
        box(a, b_, y, y + t, z - .026, z + .026, SPRING, b=pick(.0015, .002))
        for e in (-1, 1):
            c = x + e * .100
            for u in (-1, 1):
                if px > 1430 and u > 0:
                    continue
                plate([(c - .0135, z + u * .020), (c + .0135, z + u * .020), (c + .0135, z + u * .052), (c + .005, z + u * .076), (c - .005, z + u * .076), (c - .0135, z + u * .052)], [], y + .0005, y + t - .0005, SPRING, 'y', 0)
    e = -1 if k == 0 else 1                                                                       # the outer rail and its three legs, clear of the cage's side
    box(x + e * .1125 - .007, x + e * .1125 + .007, y + .0006, y + t - .0006, Z(1350), Z(1440), SPRING, b=.0015)
    for px in (1362, 1396, 1425):
        box(x + e * .1255 - .0025, x + e * .1255 + .0025, y - .060, y + t - .0008, Z(px) - .055, Z(px) + .055, SPRING, b=.001)
        bare(x + e * .1210, y + t / 2, Z(px), .010, t - .003, .10, SPRING)


def drive_spring(x, y):
    """the stamped spring over the drives: a sheet with four eight-sided windows, three bars across, a pointed finger pair at each crossing"""
    t, z0, z1 = .008, Z(1342.7), Z(1406)
    win = []
    for a, b_ in ((1350.4, 1369.6), (1380.0, 1398.8)):
        for p0, p1 in ((217.8, 233.6), (242.9, 260.9)):
            u0, u1, v0, v1 = x + X(p1) - X(239.4), x + X(p0) - X(239.4), Z(a), Z(b_)
            c = .026
            win.append([(u0 + c, v0), (u1 - c, v0), (u1, v0 + c), (u1, v1 - c), (u1 - c, v1), (u0 + c, v1), (u0, v1 - c), (u0, v0 + c)])
    plate(rect(x - .186, x + .186, z0, z1, .008), win, y, y + t, SPRING, 'y', pick(.0012, .002))
    for px in (1346.5, 1374.8, 1402.5):
        for py in (225.6, 252.0):
            c, z = x + X(py) - X(239.4), Z(px)
            for u in (-1, 1):
                plate([(c - .036, z + u * .018), (c + .036, z + u * .018), (c + .036, z + u * .040), (c + .013, z + u * .082), (c - .013, z + u * .082), (c - .036, z + u * .040)], [], y + .0006, y + t - .0006, SPRING, 'y', 0)
    for e in (-1, 1):
        for px in (1357, 1391):
            box(x + e * .1845 - .003, x + e * .1845 + .003, y - .060, y + t - .001, Z(px) - .05, Z(px) + .05, SPRING, b=.001)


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
        cbox(x, y, CAGE['rear'] + .10, .205, .096, .15, POLY, b=.004)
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
    for b, x in enumerate(DRIVE_X):
        for r, y in enumerate(DRIVE_Y):
            at('front', f'E1.S cache drive {"left" if b == 0 else "right"} {"lower" if r == 0 else "upper"}')
            box(x - .165, x + .165, y - .046, y + .046, 3.40, 4.350, BLK, r=.01, b=.008)             # the drive body
            box(x - .182, x + .182, y - .058, y + .058, 4.330, 4.404, BLK, b=.003)                  # its carrier, behind the panel: the dark line round the door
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
    at('front', 'BlueField-4 ports')
    for x in BF_PORT_X:
        y = BF_PORT_Y
        plate(rect(x - .099, x + .099, y - .050, y + .050, .004), [rect(x - .093, x + .093, y - .044, y + .044, .003)], 3.72, 4.472, CAGES, 'z', .0025, n=1)
        plate(rect(x - .0995, x + .0995, y - .0505, y + .0505, .004), [rect(x - .0915, x + .0915, y - .0425, y + .0425, .003)], 4.440, 4.486, CHD, 'z', .003, n=1)   # the lit lip round the mouth
        box(x - .0912, x + .0912, y + .020, y + .0428, 4.330, 4.458, CHD, b=.003)                   # the bright ledge inside, over the port's opening
        plate(rect(x - .0925, x + .0925, y - .0435, y + .0435), [rect(x - .089, x + .089, y - .040, y + .040)], 3.74, 4.436, GASK, 'z', 0)
        cbox(x, y - .004, 3.84, .165, .072, .22, POLY, b=.004)
        for k in range(3):                                                                         # the riding heat sink's edge seen inside the port
            bare(x, y - .032 + k * .017, 4.19, .165, .006, .50, FITB)
    at('front', 'RJ45 ports')
    for x, y in rj:
        # a champagne shell with the stepped opening, pins leaning back
        T = [(-.060, -.0425), (.060, -.0425), (.060, .009), (.034, .009), (.034, .034), (.021, .034), (.021, .055), (-.021, .055), (-.021, .034), (-.034, .034), (-.034, .009), (-.060, .009)]
        plate(rect(x - .0864, x + .0864, y - .0623, y + .0623, .005), [[(x + a, y + b_) for a, b_ in T]], 4.20, PANEL_Z + .013, CHD, 'z', .0025, n=1)
        bare(x, y, 4.19, .15, .112, .03, POLY)
        plate(rect(x - .061, x + .061, y - .044, y + .056), [[(x + a * .96, y + .004 + (b_ - .004) * .96) for a, b_ in T]], 4.205, PANEL_Z - .012, GASK, 'z', 0)   # dark inside
        for k in range(8):
            px = x - .0370 + k * .0098
            plate([(px, y - .0415), (px + .0042, y - .0415), (px + .0122, y - .013), (px + .0080, y - .013)], [], 4.345, 4.398, 'Tray contact silver', 'z', 0)
        for a, m in ((-.0545, 'Tray link light'), (.0545, 'Tray port light amber')):
            plate(rect(x + a - .0195, x + a + .0195, y + .0290, y + .0460), [], PANEL_Z + .010, PANEL_Z + .0150, m, 'z', 0)
    at('front', 'USB-C ports')
    for x, y in usb:
        plate(rect(x - .0478, x + .0478, y - .0198, y + .0198, .0198, pick(4, 8)), [rect(x - .0385, x + .0385, y - .0115, y + .0115, .0115, pick(4, 8))], 4.26, PANEL_Z + .008, CHD, 'z', .003, n=pick(1, 2))
        bare(x, y, 4.27, .07, .022, .02, POLY)
        bare(x, y, 4.350, .060, .0095, .140, 'Tray button pale')
    at('front', 'panel holes')
    for x, y, r in small:
        if HD or r > .01:
            plate(disc(x, y, r + .004, pick(14, 24)), [], 4.352, 4.366, GASK, 'z', 0)
            plate(disc(x, y, r + .004, pick(14, 24)), [disc(x, y, r - .0012, pick(14, 24))], 4.362, 4.405, GASK, 'z', 0)
        else:
            hole(x, y, PANEL_Z, r, GASK, 'z')
        if r > .01:
            plate(disc(x, y, r + .005, pick(14, 28)), [disc(x, y, r - .001, pick(14, 28))], PANEL_Z - .002, PANEL_Z + .003, CHD, 'z', pick(0, .001))
    at('front', 'buttons')
    for px in (979, 1007, 1036):
        x, y = FX(px), FY(47)
        lathe([(.0235, PANEL_Z - .002), (.0235, PANEL_Z + .006), (.0220, PANEL_Z + .008), (.0190, PANEL_Z + .008), (.0190, PANEL_Z + .001)], CHD, (x, y, 0), 'z', pick(18, 40))
        lathe([(.0172, PANEL_Z), (.0172, PANEL_Z + .008), (.0160, PANEL_Z + .0095)], 'Tray button pale', (x, y, 0), 'z', pick(18, 40))
    plate(disc(FX(979), FY(69), .007, pick(8, 16)), [], PANEL_Z - .003, PANEL_Z + .002, 'Tray link light', 'z', 0)
    at('front', 'pull tag')
    x, y = FX(611), FY(25.5)
    box(x - .087, x + .087, y - .017, y + .017, PANEL_Z - .02, FACE_Z + .022, SPRING, r=.008, b=.006)
    at('covers', 'BlueField-4 frame')
    x0, x1, z0, z1, y = X(604), X(431.5), Z(1327.5), Z(1448), .352
    win = rect(X(547), X(450), Z(1339.5), Z(1426), .02)
    tie = lambda px, py, along: [(X(py) + a, Z(px) + b_) if along else (X(py) + b_, Z(px) + a) for a, b_ in ((-.034, -.014), (-.010, -.005), (.010, -.005), (.034, -.014), (.034, .014), (.010, .005), (-.010, .005), (-.034, .014))]
    extra = [disc(X(453), Z(1438.5), .013, pick(8, 20)), disc(X(546), Z(1438.5), .013, pick(8, 20)), tie(1420.5, 564.8, False), tie(1420.5, 589.3, False), tie(1332.5, 577, True)]
    plate(rect(x0, x1, z0, z1, .015), [win] + extra, y, y + .014, FRAME, 'y', .004)
    plate(ccw(inset(ccw(win), -.030)), [inset(ccw(win), -.012)], y + .012, y + .019, FRAME, 'y', .003)   # the pressed edge round its window
    box(X(583.5), X(570.5), y + .012, y + .0185, Z(1339), Z(1446), FRAME, r=.030, b=.005)            # the pressed channel along its closed side, a small clip in it
    box(X(579), X(575), y + .017, y + .024, Z(1343), Z(1352), FRAME, r=.003, b=.002)
    box(X(578.5), X(575.5), y + .0225, y + .0250, Z(1346), Z(1350), GASK, b=.001)
    for x in (x0 + .009, x1 - .009):
        box(x - .006, x + .006, .24, y + .004, z0 + .02, z1 - .02, FRAME, b=.002)
    for px in (1343, 1424):
        box(x0 - .012, x0 + .01, y - .002, y + .012, Z(px) - .03, Z(px) + .03, FRAME, b=.003)
    at('front', 'BlueField-4 bay floor')
    box(x0 + .02, x1 - .02, .060, .075, z0 + .03, 4.36, DEEP, b=.003)                               # the dark floor seen through the window


def handles():
    at('front', 'end posts')
    for s in (-1, 1):
        m = lambda L: [(s * x, z) for x, z in L]
        # the post stands on the foot; a dark hinge gap with two knuckles between it and the face; a silver pin in the outer hook
        body = [(2.222, 4.345), (2.268, 4.345), (2.268, 4.500), (2.300, 4.535)] + [(2.352 + .118 * cos(t), 4.640 + .118 * sin(t)) for t in np.linspace(math.radians(-52), math.radians(205), pick(14, 40))] + [(2.222, 4.560)]
        plate(m(body), [], .034, FY(8), CH, 'y', .010, n=pick(2, 4))
        hook = [(2.262, 4.345), (2.330, 4.345), (2.425, 4.352), (2.440, 4.385), (2.515, 4.455), (2.522, 4.490), (2.495, 4.510), (2.470, 4.495), (2.400, 4.440), (2.372, 4.470), (2.262, 4.470)]
        plate(m(round_poly(hook, .016, pick(2, 5))), [], .034, FY(13), CH, 'y', .008, n=pick(1, 3))
        lathe([(.0135, FY(13) - .006), (.0135, FY(13) + .010), (.010, FY(13) + .014)], SILV, (s * 2.488, 0, 4.476), 'y', pick(10, 24))
        plate(rect(3.76, 4.40, .020, .415, .02), [], *sorted((s * 2.216, s * 2.262)), CH, 'x', .006)   # the bracket along the wall
        for z, y in ((3.86, .11), (3.86, .33), (4.10, .22)):
            screw(s * 2.262, y, z, .024, .012, SCS, 'x', s)
        box(*sorted((s * 2.190, s * 2.240)), .050, FY(11), 4.352, 4.440, GASK, b=.002)                # the dark inside of the gap
        for y0, y1 in ((.046, .139), (.343, FY(10))):                                                # the hinge knuckles
            lathe([(.0165, y0), (.0165, y1)], CH, (s * 2.2145, 0, 4.522), 'y', pick(12, 28))
            box(*sorted((s * 2.206, s * 2.240)), y0, y1, 4.44, 4.522, CH, b=.003)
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
            bare(x, y, z1 - .058, .064, .024, .072, 'Tray ferrule')
            for s in (-1, 1):
                bare(x + s * .0975, y - .047, z1 + .055, .010, .022, .13, 'Tray pull tab')   # under the fiber connector, which the rack plugs in above it
            plate(rect(x - .1025, x + .1025, z1 + .11, z1 + .20, .025), [rect(x - .062, x + .062, z1 + .135, z1 + .178, .018)], y - .057, y - .037, 'Tray pull tab', 'y', .005)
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
    yRail, yQ, yMan = Y['rail'] + .072, .312 + .0985, Y['manifold'][1] + .014                      # on the hose, the coupler, the manifold's top
    yV, yB, yC, yP = Y['vera'][1] + .012, Y['block'][1] + .012, Y['crossbar'][1] + .012, .358 + .010   # Vera cover, cold blocks, crossbars, power board cover
    yT = .396 + .012                                                                              # the GPU hose blocks' tops
    def skin(name, dx=0.0, flip=False, keep=lambda x, z: True):
        """the top of a drawn hose, from its own centre line, with points enough for every bend (the same in both details)"""
        path, bend, r = PIPE[name]
        L = [[p[0] + dx, p[1] + (r(p[2]) / 2 if callable(r) else r) + .004, p[2]] for p in smooth(path, bend, 8) if keep(p[0], p[2])]
        return L[::-1] if flip else L
    def hop(x, z, back=False):
        """a branch steps clearly over the header it has to cross"""
        L = [[x, yMan, z - .13], [x, yMan + .040, z - .07], [x, yMan + .040, z + .07], [x, yMan, z + .13]]
        return L[::-1] if back else L
    def heat(id, cls, pts, **kw):
        add(id, 'heat', cls, smooth(pts, .05, 4), 'cold', **kw)
    # power: the clip's fingers -> busbar under its cover -> power board -> converters -> 12 V bars -> regulators -> dies. Each run lies
    # on the copper or the board that carries it (12/27/2026): the first drawing hung over them, and began behind the tray in open air
    lying, on = PDB['y'] + .006, BOARD_TOP + .0105                                                  # on the power board; on a bay's board
    add('dc main', 'power', 'dc', [[0, .202, -4.31], [0, .202, -4.0], [0, .218, -3.7], [0, .218, .72]], under='busbar cover')
    for i, (x, z) in enumerate(IBC):
        s = 1 if x > 0 else -1
        add(f'dc converter {i + 1}', 'power', 'dc', [[0, .218, .70], [0, .218, .75], [s * .035, lying, .75], [s * .035, lying, z], [s * .108, lying, z], [s * .112, .134, z], [s * .20, .146, z], [s * .30, .146, z]], under='power board cover')   # over the bar's end, along the board, between the converter's power stages
        b = s * BAR12_X
        add(f'12 V trunk {i + 1}', 'power', 'bus12', [[x, .170, z - .15], [x, lying, z - .235], [x, lying, .55], [b, lying, .55], [b, .118, .50], [b, .118, GPU_Z - .60]], under='busbar cover')
        add(f'12 V to ConnectX-9 bay {i + 1}', 'power', 'bus12', [[x + s * .10, lying, z - .235], [s * .62, lying, .70], [s * .62, .16, .58], [s * .80, .11, .56], [s * .88, on, .56], [s * .98, on, .60], [s * .98, on, 1.62], [NIC[i][0] - s * .42, on, 1.62]])   # through the board's outlet, across the gap, into the first of the bay's supplies
    add('12 V to BlueField-4', 'power', 'bus12', [[IBC[1][0] - .10, .145, 1.21], [IBC[1][0] - .10, lying, 1.25], [IBC[1][0] - .10, lying, 1.33], [.07, lying, 1.33], [.07, lying, 1.545], [.07, on, 1.72], [.07, on, 1.84]])   # between two of the board's capacitors
    for i, (x, z) in enumerate(GPU):
        s, near = (1 if x > 0 else -1), abs(x) < 1
        for e in (-1, 1):
            zr = z + e * .60
            a = s * BAR12_X
            end = x - s * .36
            add(f'12 V to GPU {i + 1} {"rear" if e < 0 else "front"} row', 'power', 'bus12', [[a, .120, zr + e * .055], [end, .130, zr + e * .055]] if near else [[a, .120, zr + e * (.062 if e > 0 else .052)], [end, .130, zr + e * (.062 if e > 0 else .052)]])   # the rear row's run between its regulators and the NVLink connector
            for dx in (-.2, .2):
                add(f'core GPU {i + 1} {"rear" if e < 0 else "front"} {"L" if dx < 0 else "R"}', 'power', 'core', [[x + dx, .125, z + e * .54], [x + dx, .125, z + e * .475]])   # in under the package's edge
    for i, (x, z) in enumerate(CPU):                                                              # Vera: along the copper taps to its two regulator rows, then in
        s = 1 if x > 0 else -1
        for e in (-1, 1):
            zr, name = z + e * .47, 'rear' if e < 0 else 'front'
            add(f'12 V to Vera {i + 1} {name} row', 'power', 'bus12', [[s * BAR12_X, .120, zr + e * .056], [x - s * .24, .120, zr + e * .056]])
            for dx in (-.24, .24):
                add(f'core Vera {i + 1} {name} {"L" if dx < 0 else "R"}', 'power', 'core', [[x + dx, .125, z + e * .415], [x + dx, .125, z + e * .37]])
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
            add(f'ConnectX-9 {k + 1} to port {i + 1} {"lower" if j == 0 else "upper"}', 'data', 'serdes', [[q[0], lay, q[1] + .16], [q[0] + side * (.21 if j == 0 else 0), lay, q[1] + .22], [q[0] + side * (.21 if j == 0 else 0), lay, 2.75], [lane + (.03 if j else -.03), lay, 3.20], *([[lane + .03, lay, 3.49], [lane, CAGE_Y[1], 3.57]] if j else [[lane - .03, lay, 3.34], [lane, CAGE_Y[0], 3.44]]), [lane, CAGE_Y[j], 4.50]])   # the upper port's rises inside the stacked cage, past the bay plate's edge
    add('BlueField-4 to its ports', 'data', 'serdes', [[0, lay, DPU[1] + .30], [0, lay, 2.80], [BF_PORT_X[1], lay, 3.40], [BF_PORT_X[1], BF_PORT_Y, 3.74], [BF_PORT_X[1], BF_PORT_Y, 4.48]])
    # coolant, on the skin of the hoses it runs in; every route rides the cooling layer
    # supply comes in on the left, crosses the manifold at z -.55 and drops a branch to each coupler; return gathers at z -.15
    # and leaves on the right. A branch that has to cross the other header steps over it.
    x, zS, zR = RAIL_X, -.55, -.15
    heat('inlet', 'cool', [[-x, COUPLER_Y + .092, -4.50], [-x, COUPLER_Y + .132, -4.10], [-x, .432, -3.97], [-x, .432, Z(450)], [-x, yRail, Z(464)], [-x, yRail, Z(786)], [-x, yMan, Z(797)], [-x, yMan, zS]], carrier='main')
    heat('outlet', 'warm', [[x, yMan, zR], [x, yMan, Z(797)], [x, yRail, Z(786)], [x, yRail, Z(464)], [x, .432, Z(450)], [x, .432, -3.97], [x, COUPLER_Y + .132, -4.10], [x, COUPLER_Y + .092, -4.50]], carrier='main')
    heat('manifold supply', 'cool', [[-x, yMan, zS], [QD_FRONT[0]['x'], yMan, zS]], carrier='main')
    heat('manifold return', 'warm', [[QD_FRONT[3]['x'], yMan, zR], [x, yMan, zR]], carrier='main')
    for q in QD_REAR:
        i = q['chip']; o = 0 if i else 286.5; warm = q['side'] == 'warm'; h = X((286 if warm else 429) + o); car = f'chip-{i}'
        over = [[q['x'], yMan, zR], *(hop(q['x'], zS, True) if i == 0 else [])] if warm else [[q['x'], yMan, zS]]
        p = [*over, [q['x'], yMan, Z(798)], [q['x'], yQ, Z(788)], [q['x'], yQ, Z(762)], [q['x'], .366, Z(752)], [q['x'], .366, Z(704)], [q['x'], yV, Z(695)], [q['x'], yV, Z(655)], [h, yV, Z(645)], [h, yV, Z(624)]]
        hose = skin(f'{"return a" if warm else "supply"} {i}', flip=True, keep=lambda x, z: z < Z(616))
        p += hose + [[hose[-1][0], yT, Z(564)], [hose[-1][0], yT, Z(557)]]
        heat(f'superchip {i + 1} {"return" if warm else "supply"}', q['side'], p[::-1] if warm else p, carrier=car)
        if warm:                                                                                  # the two straight hoses beside it join it over the Vera cover
            for name, py, to in (('b', 339.8, 286), ('c', 366.9, 339.8)):
                heat(f'superchip {i + 1} return {name}', 'warm', [[X(py + o), yT, Z(557)], [X(py + o), yT, Z(564)], *skin(f'return {name} {i}', keep=lambda x, z: Z(569) < z < Z(616)) , [X(py + o), Y['hose'] + .061, Z(572)], [X(py + o), Y['hose'] + .061, Z(616)], [X(py + o), yV, Z(624)], [X(py + o), yV, Z(645)], [X(to + o), yV, Z(645)]], carrier=car)
        else:                                                                                     # the bow hose carries supply on to the second GPU's plate
            loop = skin(f'loop {i}', flip=True, keep=lambda x, z: z < Z(541))
            heat(f'GPU loop {i + 1}', 'cool', [[loop[0][0], yT, Z(557)], [loop[0][0], yT, Z(548)], *loop, [loop[-1][0], yT + .002, Z(548)], [loop[-1][0], yT + .002, Z(557)]], carrier=car)
    for q in QD_FRONT:
        i, warm = q['bay'], q['side'] == 'warm'
        o = 0 if i else 402.5; car = f'nic-{i}'
        c, e = X((225.8 if warm else 364.2) + o), -1 if warm else 1                               # the latch block's middle; the hose leaves it on the bay's inner side
        hose = skin(f'bay {"return" if warm else "supply"} {i}', keep=lambda x, z: abs(x - c) > .115 and z < Z(1096))
        over = [[q['x'], yMan, zR]] if warm else [[q['x'], yMan, zS], *(hop(q['x'], zR) if i == 1 else [])]
        p = [*over, [q['x'], yMan, Z(960)], [q['x'], yQ, Z(973)], [q['x'], yQ, Z(997)], [q['x'], .404, Z(1002)], [q['x'], .404, Z(1034)], [q['x'], .384, Z(1040)], [q['x'], .384, Z(1044.3)], [c + e * .098, .384, Z(1044.3)],
             *hose, [X((236 if warm else 350) + o), yC, Z(1102)], [X((240 if warm else 347) + o), yC, Z(1117)], [X((254 if warm else 334) + o), yB, Z(1128)], [X((254 if warm else 334) + o), yB, Z(1180)]]
        heat(f'ConnectX-9 bay {i + 1} {"return" if warm else "supply"}', q['side'], p[::-1] if warm else p, carrier=car)
    for i in (0, 1):
        o = 0 if i else 402.5; car = f'nic-{i}'
        heat(f'ConnectX-9 bay {i + 1} bypass', 'cool', [[X(350 + o), yC, Z(1102)], [X(356 + o), yC, Z(1112)], [X(363.5 + o), yC, Z(1124)], [X(363.5 + o), yC, Z(1143)], *skin(f'bypass {i}', keep=lambda x, z: z > Z(1148) and x < X(338 + o)), [X(332 + o), .353, Z(1235.5)]], carrier=car)
        # the drives' flat hose holds both ways side by side; the cages' go out on one hose and back on the other
        on = lambda name, dx=0.0, flip=False: skin(f'{name} {i}', dx, flip, keep=lambda x, z: Z(1222) < z < Z(1431))
        up = lambda py, dx=0.0: [[X(py + o) + dx, yB, Z(1180)], [X(py + o) + dx, yB, Z(1216.5)], [X(py + o) + dx, Y['flatHose'][1] + .004, Z(1222.5)]]
        a, b_ = on('drives', -.036), on('drives', .036)
        heat(f'ConnectX-9 bay {i + 1} to the drives', 'cool', up(271.4, -.036) + a, carrier=car)
        heat(f'ConnectX-9 bay {i + 1} from the drives', 'warm', [a[-1]] + (b_ + up(271.4, .036)[::-1] if b_[0][2] > b_[-1][2] else b_[::-1] + up(271.4, .036)[::-1]), carrier=car)
        a, b_ = on('cages b'), on('cages a')
        heat(f'ConnectX-9 bay {i + 1} to the cages', 'cool', up(316.3) + a, carrier=car)
        heat(f'ConnectX-9 bay {i + 1} from the cages', 'warm', [a[-1]] + b_[::-1] + up(294.0)[::-1], carrier=car)
    # BlueField-4: over the power board cover from the manifold, through the cold block, out on one flat hose and back on the other
    out, back = skin('dpu supply', keep=lambda x, z: z > Z(1222)), skin('dpu return', keep=lambda x, z: z > Z(1222))
    line = lambda x: [[x, yMan, Z(937)], [x, yP, Z(945)], [x, yP, Z(1094)], [x, yC, Z(1101)], [x, yC, Z(1117)], [x, yB, Z(1128)], [x, yB, Z(1216.5)], [x, Y['flatHose'][1] + .004, Z(1222.5)]]
    xs, xr = X(531.7), X(496.5)
    heat('BlueField-4 supply', 'cool', [[xs, yMan, zS], *hop(xs, zR), *line(xs), *out], carrier='dpu')
    heat('BlueField-4 return', 'warm', [out[-1], *back[::-1], *line(xr)[::-1], [xr, yMan, zR]], carrier='dpu')
    for i, (gx, gz) in enumerate(GPU):
        add(f'heat GPU {i + 1}', 'heat', 'hot', [[gx, .220, gz], [gx, .300, gz]], 'packages', role='source')
    for i, (gx, gz) in enumerate(CPU):
        add(f'heat Vera {i + 1}', 'heat', 'hot', [[gx, .213, gz], [gx, .386, gz]], 'packages', role='source')
    for i, (gx, gz) in enumerate(NIC):
        add(f'heat ConnectX-9 bay {i + 1}', 'heat', 'hot', [[gx, .130, gz], [gx, .390, gz]], 'base', role='source')
    add('heat BlueField-4', 'heat', 'hot', [[0, .215, DPU[1]], [0, .390, DPU[1]]], 'packages', role='source')
    soc = [m for m in SOCAMM_AT if m['cpu'] == 1 and m['side'] == 1 and m['k'] == 1][0]
    top = Y['manifold'][1]
    pins = {   # id: where its pin stands, what it rides, whether the cooling layer and the covers are lifted for it, a camera
        'power': {'clip': pin([0, .42, -4.0], 'base', 'seated', [1.75, 1.35, -7.0], [0, .20, -3.95], lift='covers'),
                  'ibc': pin([IBC[0][0], .30, IBC[0][1]], 'base', 'lifted', [-.62, .86, 2.05], [-.30, .13, .92]),
                  'vrm': pin([1.17, .19, GPU_Z + .60], 'base', 'lifted', [.85, .78, -.75], [1.12, .13, -2.25]),
                  'gpu': pin([1.53, .24, GPU_Z], 'packages', 'lifted', [1.24, .98, -1.62], [1.53, .14, -2.80]),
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
    name_at = lambda x, z, w: [x - w * .425 + (.020 + .017) * w / .38 + .145 / 2 * w / .38, .1721, z + w * .425 * .755]
    # the GPU's name on the front edge of its substrate: the lid over the package carries no lettering
    prints = {'gpuName': [{'from': [x, .140, z + .496], 'dir': [0, 0, -1]} for x, z in GPU], 'gpuNameSize': [.183, .040],
              'chipName': [{'text': 'ConnectX-9', 'at': name_at(x, z, CX9_SIZE), 'size': [.145, .030]} for x, z in CX9] + [{'text': 'BlueField-4', 'at': name_at(*DPU, DPU_SIZE), 'size': [.244, .0505]}]}   # the names the page's own part list uses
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
        'lift': {'web': 2.0, 'apart_m': .20}, 'prints': prints,
        'coolingLists': {'liftOnPick': sorted({k for m in pins.values() for k, v in m.items() if (v if isinstance(v, dict) else pins['power'].get(v) or pins['data'].get(v))['coolingLayer'] == 'lifted'}),
                         'coversOnly': ['clip', 'nvconn'], 'seatOnPick': ['coldplates', 'manifold', 'qd']}, 'pins': pins, 'flows': flows, 'powerGlow': glow})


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


def shared_faces(least=1e-4):
    """pairs of solids of different materials that show the same plane the same way over more than `least` square units (1 mm2):
    they would flicker in the browser and in Unreal"""
    P = np.concatenate([q[3] for q in SOLIDS if q[0] != 'modules']); own = np.concatenate([np.full(len(q[3]), k) for k, q in enumerate(SOLIDS) if q[0] != 'modules'])
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); A = np.linalg.norm(n, axis=1) / 2
    keep = A > 2e-5
    P, own, n = P[keep], own[keep], n[keep] / (2 * A[keep])[:, None]
    d = (n * P[:, 0]).sum(1)
    mats = {m: k for k, m in enumerate(sorted({q[2] for q in SOLIDS}))}
    mat = np.array([mats[SOLIDS[o][2]] for o in own])
    out = {}
    for shift in (0, .5):                                                                         # two gridings, so no pair falls on a cell's edge
        key = np.c_[np.round(n * 200), np.floor(d / 3e-4 + shift)].astype(np.int64)
        _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
        order = np.argsort(inv, kind='stable'); cuts = np.flatnonzero(np.diff(inv[order])) + 1
        for ix in np.split(order, cuts):
            if len(ix) < 2 or len(set(mat[ix])) < 2:
                continue
            u = np.cross(n[ix[0]], (0, 1, 0) if abs(n[ix[0]][1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(n[ix[0]], u)
            Q = np.stack([P[ix] @ u, P[ix] @ w], -1); lo, hi = Q.min(1), Q.max(1)
            for a in range(len(ix)):
                hit = np.flatnonzero((mat[ix] > mat[ix[a]]) & (lo < hi[a] - 1e-4).all(1) & (hi > lo[a] + 1e-4).all(1))
                for b in hit:
                    ar = clipped(Q[a], Q[b])
                    if ar > 1e-7:
                        k = (own[ix[a]], own[ix[b]], tuple(np.round(n[ix[0]], 1) + 0.))
                        out.setdefault(k, {})[(ix[a], ix[b])] = ar
    bad = [(sum(v.values()), k) for k, v in out.items()]
    return sorted((q for q in bad if q[0] > least), reverse=True)


def clipped(A, B):
    """area two triangles share"""
    if np.cross(B[1] - B[0], B[2] - B[0]) < 0:
        B = B[::-1]
    r = [tuple(p) for p in A]
    for k in range(3):
        a, b = B[k], B[(k + 1) % 3]; o = []
        s = [(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) for p in r]
        for m in range(len(r)):
            c, e, x, y = r[m], r[(m + 1) % len(r)], s[m], s[(m + 1) % len(r)]
            if x >= 0:
                o.append(c)
            if (x >= 0) != (y >= 0):
                t = x / (x - y); o.append((c[0] + t * (e[0] - c[0]), c[1] + t * (e[1] - c[1])))
        r = o
        if len(r) < 3:
            return 0.
    return abs(sum(r[k][0] * r[(k + 1) % len(r)][1] - r[(k + 1) % len(r)][0] * r[k][1] for k in range(len(r)))) / 2


def floating(gap=.0025):
    """solids that touch nothing (0.25 mm allowed): seated all together, and the lifted cooling and covers on their own"""
    bad = []
    for word, groups in (('seated', set(GROUPS)), ('lifted', {'cold', 'covers'}), ('front', {'front'})):
        L = [k for k, q in enumerate(SOLIDS) if q[0] in groups]
        T = np.concatenate([SOLIDS[k][3] for k in L]); own = np.concatenate([np.full(len(SOLIDS[k][3]), k) for k in L])
        V = [tuple(v) for v in T.reshape(-1, 3)]
        tree = BVHTree.FromPolygons(V, np.arange(len(V)).reshape(-1, 3).tolist(), all_triangles=True)
        up = {k: k for k in L}
        def top(k):
            while up[k] != k:
                up[k] = up[up[k]]; k = up[k]
            return k
        for a, b in tree.overlap(tree):
            x, y = top(own[a]), top(own[b])
            if x != y:
                up[x] = y
        def groups_():
            G = {}
            for k in L:
                G.setdefault(top(k), []).append(k)
            return sorted(G.values(), key=len, reverse=True)
        for g in groups_()[1:]:                                                                    # parts that only rest on each other
            for k in g:
                for p in np.unique(SOLIDS[k][3].reshape(-1, 3), axis=0):
                    for _, _, f, _ in tree.find_nearest_range(Vector(p), gap):
                        x, y = top(k), top(own[f])
                        if x != y:
                            up[x] = y
        bad += [(word, SOLIDS[g[0]], len(g)) for g in groups_()[1:]]
    return bad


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
    if HD:
        doc['lands_empty'] = EMPTY            # land patterns of the board's picture with no part on them: [ref, x, z, w, d]
    (OUT / f'kit-{DETAIL}.json').write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8')
    (OUT / 'layout.json').write_text(json.dumps(layout(), indent=1) + '\n', encoding='utf-8')
    return doc


for part in (chassis, boards, packages, power, connectors, management, gpu_covers, vera_covers, manifold, rear_loop, bays, covers, faceplate, modules):
    part()
if HD:                                                                                            # last, round everything that stands on the boards
    for x_, z_, w_, d_ in [(*c, CPU_SIZE[0] + .03, CPU_SIZE[1] + .03) for c in CPU] + [(*g, PKG['substrate'][0] + .03, PKG['substrate'][1] + .03) for g in GPU] + [(m['x'], m['z'], SOCAMM['w'], SOCAMM['len']) for m in SOCAMM_AT]:
        use(x_, z_, w_, d_)
    for a in ((X(434), X(386), Z(1190), 4.3), (X(642), X(750), Z(945), Z(992)), (X(242), X(350), Z(945), Z(992)), (-.17, .17, -3.9, .75), (X(384.5) - .04, X(384.5) + .04, .9, 4.3),
              (X(607.5) - .04, X(607.5) + .04, .9, 4.3), (-2.2, 2.2, MID_Z - .2, MID_Z + .2), (-2.2, 2.2, CAGE['rear'] - .1, 4.4)):
        USED.append((min(a[:2]), max(a[:2]), *a[2:]))
    for z_ in (GPU_Z + .60, CPU_Z - .47, CPU_Z + .47):                                              # the 12 V tabs
        use(.47, z_, .66, .14); use(-.47, z_, .66, .14)
    for x_, z_ in [(x_ + dx, z_) for x_ in SUPER_X for dx in (-.93, .93) for z_ in (-3.47, -2.05, -.48)]:
        use(x_, z_, .06, .06)
    fill_lands()
where = lambda P: ' '.join(f'{c}[{a:.3f},{b:.3f}]' for c, a, b in zip('xyz', P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)))
for area, (a, b, n) in shared_faces():
    FAIL.append(f'shared face {area * 100 * 100:.1f} mm2 facing {n}: {SOLIDS[a][0]} / {SOLIDS[a][1]} / {SOLIDS[a][2]} {where(SOLIDS[a][3])} and {SOLIDS[b][1]} / {SOLIDS[b][2]} {where(SOLIDS[b][3])}')
for word, q, n in floating():
    FAIL.append(f'floating when {word} ({n} solids): {q[0]} / {q[1]} / {q[2]} {where(q[3])}')
DOC = write()
for f in FAIL:
    print('RUBIN_TRAY_FAIL', f)
print('RUBIN_TRAY', DETAIL, DOC['triangles'], 'triangles', {g: i['triangles'] for g, i in DOC['groups'].items()}, [(f['file'], round(f['bytes'] / 1e6, 2)) for f in DOC['files']])
if FAIL:
    raise SystemExit(1)
print('RUBIN_TRAY_DONE')
