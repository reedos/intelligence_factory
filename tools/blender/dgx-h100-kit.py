"""The DGX H100 server, whole: one model for the website and the Unreal build (12/26/2026, close-up finding L4.7).

What: every piece of static hardware of the 8U server, drawn once here from numbers read off NVIDIA's own figures in the DGX
H100/H200 user guide (GPU tray, motherboard tray, rear panel modules, port view, front view), at one of two levels of detail:
  web   one GLB for the page: single-step bevels, plain screws; pierced sheets are flat faces whose holes the page draws
        (src/scenes/pierced-sheet.js), so a mesh of thousands of holes costs four triangles
  hd    one GLB per group for Unreal: rounded bevels, hex sockets, real holes in every pierced sheet
Same layout, part names, groups and material names in both. No picture, texture, logo, wordmark, lettering or label of NVIDIA's is
copied: shapes and places only. The heat sinks' gold covers and the grip bars are plain. What the figures do not show is plain
and said to be representative where it is made.

Frame and units: tray units of 10 cm (x right seen from the front, y up from the chassis floor, z toward the front, origin at the
middle of the 0.9 m envelope), as src/scenes/dgx-h100-layout.js, whose record this script reads from kits/dgx-h100/layout.json
(node tools/dgx-h100-layout.mjs). The GLBs are in metres, +Y up.

Groups (one node each in the web file, one file each in hd). What moves, and how, is in kit-<detail>.json "groups":
  base      chassis, both trays with their boards, fans' housings, midplane, supplies, cables, seven of the eight GPU heat sinks
  packages  the eight GPU packages, closed as they ship (src/scenes/gpu-package.js)
  cooling   the front-right GPU's heat sink: the site lifts it to show the package under it
  front     what is on the front face: black panel, twelve fan modules' fronts with their grip bars, drives, console, rack ears
  rear      what is on the rear face: pierced sheet, handles, brackets, cages, small ports, supply fronts. The rack level draws it on
            its closed servers too
  modules   the four optical modules in the rear cages (the figures show them empty: hide this node to match them)
  near      hd only: the near side wall and side duct, which the page leaves away, as a section, so both trays can be seen

Usage: blender -b --factory-startup --python-exit-code 1 -P tools/blender/dgx-h100-kit.py -- web|hd [out_dir]
Writes dgx-h100-web.glb or dgx-h100-<group>-hd.glb and kit-<detail>.json. Ends with exit code 1 if a solid is open or inside out,
two materials share a face or a part touches nothing. Prints DGX_H100_DONE."""
import json, math, pathlib, re, sys
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import numpy as np
import kit_solids as K
from kit_solids import at, plate, box, cbox, bare, lathe, tube, strap, screw, hole, rect, disc, round_poly, solid, pick

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DETAIL = ARGS[0] if ARGS else 'web'
if DETAIL not in ('web', 'hd', 'rack'):
    print('DGX_H100_FAIL first argument: web, hd or rack'); raise SystemExit(1)
HD = DETAIL == 'hd'
RACK = DETAIL == 'rack'            # only the rear and its seated modules, drawn plainer: the closed servers' rears in the rack (tools/dgx-rack-rears.mjs)
OUT = pathlib.Path(ARGS[1] if len(ARGS) > 1 else HERE / 'kits/dgx-h100').resolve()
OUT.mkdir(parents=True, exist_ok=True)
L = json.loads((HERE / 'kits/dgx-h100/layout.json').read_text(encoding='utf-8'))
pi, sin, cos = math.pi, math.sin, math.cos
W, H, ZF, ZB, ZM, MY, GY, DECK = (L[k] for k in ('W', 'H', 'ZF', 'ZB', 'ZM', 'my', 'gy', 'deck'))
GPUS = [(x, z) for z in L['gpuZ'] for x in L['gpuX']]
SINK_TOP = L['sink']['top']
OS = {k: v * 10 for k, v in L['osfp'].items() if not isinstance(v, list)}
QS = {k: v * 10 for k, v in L['qsfp'].items() if not isinstance(v, list)}
ZR = -4.47                                                          # the rear sheets' outer face (the envelope's end is ZB)
ZT = ZM - .06                                                       # both trays' front edge, at the midplane's connectors

# name: (base colour linear, metallic, roughness, finish word of kit-finish.js / M_IF_HDSurface, what it is)
LOOKS = {
    'Tray steel': ((.70, .71, .715), 1.0, .34, 'Brushed', 'the bright sheet steel: walls, pans, frames, beams, side ducts, brackets'),
    'Tray sheet hex, steel': ((.72, .73, .735), 1.0, .36, 'none', 'pierced sheet over the GPU tray\'s rear: hexagon holes, drawn by the page'),
    'Tray sheet vent, steel': ((.72, .73, .735), 1.0, .36, 'none', 'small hexagon vents in the rear panels, drawn by the page'),
    'Tray sheet slot, steel': ((.72, .73, .735), 1.0, .36, 'none', 'the rows of upright slots in the card brackets, drawn by the page'),
    'Tray sheet hex, black': ((.020, .0205, .022), .10, .46, 'none', 'black honeycomb over the fans, drawn by the page'),
    'Tray champagne': ((.44, .372, .262), .90, .38, 'Blast', 'the GPU heat sinks\' covers, the fan modules\' grip bars and the rack ears: champagne anodized metal'),
    'Tray fan black': ((.0165, .0168, .0178), .0, .46, 'Peel', 'front panel, fan modules, drive carriers: satin black'),
    'Tray mold black': ((.0085, .0086, .0090), .0, .52, 'Grain', 'black air guides and liners in the GPU tray'),
    'Tray clear gray': ((.105, .110, .118), .0, .20, 'none', 'see-through gray plastic: the air shroud over the NVSwitches, the end strips of the GPU heat sinks'),
    'Tray clear tab': ((.042, .044, .048), .0, .34, 'none', 'the darker tabs at the clear strips\' ends'),
    'Tray clear insert': ((.52, .53, .54), .0, .36, 'none', 'the plain pale strips inside the clear end strips'),
    'Tray heat sink fins': ((.66, .67, .685), 1.0, .32, 'none', 'heat sink fins'),
    'Tray fin band': ((.30, .305, .315), .90, .44, 'none', 'the gray folded strips down both sides of each finned block, front and rear (rear figure)'),
    'Tray fin shade': ((.0100, .0102, .0108), .0, .80, 'none', 'the dark between the fins: a core 3 to 5 mm in, so nothing shows through a stack. What is really inside (the pipes) no figure shows'),
    'Tray duct gray': ((.085, .087, .092), .3, .50, 'none', 'the dark lining on the side walls behind the NVSwitch air dam (representative)'),
    'Tray air panel': ((.74, .742, .735), .0, .48, 'none', 'the pale plain panel high behind the rear sheet, the brightest thing there in the figure'),
    'Tray fin gray': ((.185, .188, .195), .85, .40, 'none', 'the NVSwitch heat sinks\' fins, darker behind the pierced sheet, as in the rear figure'),
    'Tray fin black': ((.032, .033, .036), .55, .40, 'none', 'the fins of the bus converters'),
    'Tray sink copper': ((.86, .47, .30), 1.0, .30, 'Brushed', 'heat sink bases'),
    'Tray screw steel': ((.74, .75, .755), 1.0, .28, 'Machined', 'plated screws'),
    'Tray screw black': ((.030, .031, .033), .85, .30, 'Machined', 'black captive screws'),
    'Tray gasket black': ((.0055, .0055, .0060), .0, .80, 'none', 'drilled holes, recesses'),
    'Tray solder mask': ((.034, .100, .036), .10, .46, 'none', 'boards (tray-pcb.js paints this material on the site)'),
    'Tray solder pins': ((.52, .525, .53), .9, .40, 'none', 'pins soldered through a board'),
    'Tray vertical board': ((.026, .078, .030), .08, .52, 'none', 'upright boards: midplane, drive backplane, risers'),
    'Tray board edge': ((.42, .35, .22), .05, .55, 'none', 'bare laminate edges and the top edges of the DIMMs'),
    'Tray busbar copper': ((.90, .52, .36), 1.0, .30, 'Brushed', 'bare copper bars and straps'),
    'Tray contact gold': ((.83, .61, .22), 1.0, .30, 'none', 'gold contacts'),
    'Tray connector black': ((.0115, .0118, .0125), .0, .50, 'Grain', 'connector housings and DIMM slots'),
    'Tray connector gray': ((.17, .175, .185), .20, .48, 'none', 'pin headers'),
    'Tray connector white': ((.66, .66, .63), .0, .50, 'Grain', 'small white connectors and cable ties'),
    'Tray chip black': ((.014, .014, .016), .05, .46, 'none', 'molded parts'),
    'Tray inductor': ((.055, .058, .064), .35, .50, 'none', 'inductors'),
    'Tray passive tan': ((.36, .30, .20), .05, .60, 'none', 'ceramic capacitors'),
    'Tray chip lid': ((.42, .425, .43), 1.0, .34, 'Brushed', 'lids of the CPUs and the ConnectX-7s'),
    'Tray supply black': ((.0135, .0137, .0145), .0, .50, 'Grain', 'the supplies\' inlets and grips'),
    'Tray supply steel': ((.36, .365, .372), 1.0, .42, 'Brushed', 'the supplies\' cases'),
    'Tray latch green': ((.52, .66, .055), .0, .44, 'Grain', 'yellow-green latches and thumb-screw collars: what a hand may pull'),
    'Tray vga blue': ((.030, .042, .36), .0, .46, 'none', 'the VGA port\'s insert'),
    'Tray cage steel': ((.56, .56, .55), 1.0, .32, 'Brushed', 'port cages'),
    'Tray densilink cable': ((.140, .345, .405), .0, .46, 'none', 'the four DensiLink cables: pale blue-green jackets, as in the figure'),
    'Tray cable black': ((.0100, .0102, .0108), .0, .54, 'none', 'black cables'),
    'Tray display dark': ((.0045, .0050, .0060), .0, .16, 'none', 'the code display, off'),
    'Tray link light': ((.10, .62, .16), .0, .40, 'none', 'supply lights (emissive)'),
    'Tray port light red': ((.55, .10, .085), .0, .42, 'none', 'the small red dot on each fan module'),
    'Tray module shell': ((.56, .56, .55), 1.0, .36, 'Blast', 'optical module shells'),
    'Tray pull tab': ((.020, .021, .023), .0, .60, 'Grain', 'module pull tabs, black'),
    'Tray ferrule': ((.50, .45, .34), .0, .50, 'none', 'MPO ferrules'),
    # the GPU packages: names the site finishes by (gpu-package.js, package-closed.js)
    'GPU module board': ((.0072, .0076, .0086), .10, .48, 'none', 'the SXM5 module\'s own board, near black'),
    'GPU package substrate solder mask': ((.005, .018, .014), .05, .45, 'none', 'GPU package substrate'),
    'CoWoS-S silicon interposer': ((.030, .036, .050), .50, .34, 'none', 'interposer'),
    'GPU die silicon backside': ((.068, .084, .122), .35, .30, 'none', 'GPU die'),
    'HBM molded top': ((.035, .038, .045), .05, .50, 'none', 'HBM3 stacks'),
    'Blank silicon spacer': ((.045, .052, .070), .35, .34, 'none', 'the blank at the sixth memory site'),
    'Package mold, between the dies': ((.012, .0125, .0135), .3, .10, 'none', 'mold between the silicon, ground flat with it'),
    'Package mold, ground flat': ((.034, .035, .037), .0, .42, 'none', 'mold round the silicon'),
    'Package ring, matt metal': ((.60, .59, .565), 1.0, .55, 'none', 'the package\'s metal ring'),
    'Package ceramic parts': ((.36, .30, .20), .05, .60, 'none', 'tiny parts beside the silicon'),
}
ST, CHAMP, FANB, MOLD, CLR, INS, FIN, CUB = 'Tray steel', 'Tray champagne', 'Tray fan black', 'Tray mold black', 'Tray clear gray', 'Tray clear insert', 'Tray heat sink fins', 'Tray sink copper'
SCS, SCB, GASK, PCB, VB, EDGE, CU, GOLD = 'Tray screw steel', 'Tray screw black', 'Tray gasket black', 'Tray solder mask', 'Tray vertical board', 'Tray board edge', 'Tray busbar copper', 'Tray contact gold'
CBLK, CGRY, CWHT, CHIP, IND, TAN, LID = 'Tray connector black', 'Tray connector gray', 'Tray connector white', 'Tray chip black', 'Tray inductor', 'Tray passive tan', 'Tray chip lid'
CAGE, TEAL, CABLE, GRN, PSU = 'Tray cage steel', 'Tray densilink cable', 'Tray cable black', 'Tray latch green', 'Tray supply steel'
EMISSIVE = {'Tray link light': ((.25, .95, .30), .5), 'Tray port light red': ((.9, .16, .12), .12)}
ALPHA = {CLR: .52}
GROUPS = {
    'base': {'node': 'IFX_TRAY_BASE', 'word': 'hardware', 'apart_move_m': [0, 0, 0]},
    'packages': {'node': 'IFX_PACKAGE_LAYER', 'word': 'packages', 'apart_move_m': [0, 0, 0]},
    'cooling': {'node': 'IFX_COOLING_LAYER', 'word': 'cooling', 'apart_move_m': [0, .10, 0]},
    'front': {'node': 'IFX_FRONT_LAYER', 'word': 'front', 'apart_move_m': [0, 0, 0]},
    'rear': {'node': 'IFX_REAR_LAYER', 'word': 'rear', 'apart_move_m': [0, 0, 0]},
    'modules': {'node': 'IFX_MODULE_LAYER', 'word': 'modules', 'apart_move_m': [0, 0, 0]},
    'near': {'node': 'IFX_NEAR_SIDE', 'word': 'near side', 'apart_move_m': [0, 0, 0], 'hd_only': True},
}
# hd only: the pieces Unreal takes the server apart into (its level 4: sinks up, GPU tray up, motherboard tray out of the rear, ...), one
# file each. What the rear face is made of goes with the tray it is bolted to, in a file of its own (-rear): the rack's closed servers
# wear those four files. The web groups above are not changed.
if HD:
    GROUPS = {g: {'node': f'IFX_{g.upper()}', 'word': g, 'apart_move_m': m} for g, m in {
        'base': [0, 0, 0], 'front': [0, 0, .20], 'gpu_tray': [0, .20, 0], 'sinks': [0, .32, 0], 'memory': [0, .10, -.56], 'motherboard': [0, 0, -.56],
        'psus': [0, 0, -.16], 'base-rear': [0, 0, 0], 'gpu_tray-rear': [0, .20, 0], 'motherboard-rear': [0, 0, -.56], 'psus-rear': [0, 0, -.16],
        'packages': [0, .20, 0], 'modules': [0, 0, -.56], 'near': [0, 0, 0]}.items()}
    HOME = (('sinks', (r'GPU \d+ heat sink', r'NVSwitch \d+ heat sink', 'air shroud', 'air guides')),
            ('gpu_tray', ('GPU tray', 'HGX', 'bus converter', 'PCIe switch 3', r'NVSwitch \d+$', 'GPU module', 'side duct', 'steel lid beam', 'front lid', 'rear air panel')),
            ('memory', (r'CPU \d+ heat sink', 'DIMM bank')),
            ('psus', ('power supply',)), ('front', ('fan ', r'U.2 drive \d+$')),
            ('base', ('chassis', 'midplane', 'drive backplane', 'power distribution')))
    _at = at

    def at(group, part):
        home = next((h for h, names in HOME if any(re.match(n, part) for n in names)), None)
        if group == 'rear':
            home = (home or 'motherboard') + '-rear'
        elif group in ('base', 'cooling'):
            home = home or 'motherboard'
        else:
            home = group
        _at(home, part)
K.setup(HD, GROUPS, LOOKS, EMISSIVE, ALPHA, GASK, SCS, plain=(lambda part: not part.startswith('power supply')) if RACK else None)


# --------------------------------------------------------------------------------------------------------- small helpers
# flat-topped hexagons in upright columns, the figures' lattice: p the pitch up a column, `open` the hole across its flats over the
# pitch. Slots: p across, q up. Numbers: dgx-h100-layout.js DGX_SHEETS; the page draws the same lattices (src/scenes/pierced-sheet.js).
SHEETS = {q['id']: {**q, 'web': q['material'], 'hd': FANB if q['id'] == 'fan' else ST} for q in L['sheets']}


def clip(P, x0, x1, y0, y1):
    """a hole cut off at a window's edge"""
    for a, v, q in ((0, x0, 1), (0, x1, -1), (1, y0, 1), (1, y1, -1)):
        O = []
        for i, p in enumerate(P):
            n = P[(i + 1) % len(P)]
            pi_, ni = q * (p[a] - v) >= 0, q * (n[a] - v) >= 0
            if pi_:
                O.append(p)
            if pi_ != ni:
                k = (v - p[a]) / (n[a] - p[a])
                O.append((p[0] + k * (n[0] - p[0]), p[1] + k * (n[1] - p[1])))
        P = O
        if len(P) < 3:
            return None
    return P if max(p[0] for p in P) - min(p[0] for p in P) > .008 and max(p[1] for p in P) - min(p[1] for p in P) > .008 else None


def sheet(kind, x0, x1, y0, y1, z, s=1, t=.012, keep=()):
    """a pierced sheet across z (s: the side its outer face looks to), t deep. keep: rectangles without holes"""
    S = SHEETS[kind]
    if not HD:
        for zz, out in ((z, s), (z - s * t, -s)):                                                  # each looks its own way, so the site's shading pass finds the sheet from both sides
            solid(np.array([(x0, y0, zz), (x1, y0, zz), (x1, y1, zz), (x0, y1, zz)], float), [(0, 1, 2), (0, 2, 3)] if out > 0 else [(0, 2, 1), (0, 3, 2)], S['web'], closed=False)
        return
    p, H_ = S['p'], []
    if S['kind'] == 'hex':
        c, r = p * math.sqrt(3) / 2, S['open'] * p / math.sqrt(3)
        n, m = int((x1 - x0) / 2 / c) + 1, int((y1 - y0) / 2 / p) + 1
        for i in range(-n, n + 1):
            for j in range(-m, m + 1):
                x, y = (x0 + x1) / 2 + i * c, (y0 + y1) / 2 + (j + (i % 2) / 2) * p
                if not S['whole']:                                                                 # this one runs on under its frame
                    P = clip([(x + r * cos(pi / 3 * k), y + r * sin(pi / 3 * k)) for k in range(6)], x0 + .0025, x1 - .0025, y0 + .0025, y1 - .0025)
                    if P:
                        H_.append(P)
                    continue
                if x - r > x0 + .006 and x + r < x1 - .006 and y - r > y0 + .006 and y + r < y1 - .006 and not any(a - r < x < b + r and c_ - r < y < d + r for a, b, c_, d in keep):
                    H_.append([(x + r * cos(pi / 3 * k), y + r * sin(pi / 3 * k)) for k in range(6)])
    else:
        q, (ow, oh) = S['q'], S['open']
        n, m = int((x1 - x0) / p), max(1, int((y1 - y0) / q))
        for i in range(n):
            for j in range(m):
                x, y = (x0 + x1) / 2 + (i - (n - 1) / 2) * p, (y0 + y1) / 2 + (j - (m - 1) / 2) * q
                H_.append(rect(x - ow * p / 2, x + ow * p / 2, y - oh * q / 2, y + oh * q / 2))
    plate(rect(x0, x1, y0, y1), H_, *sorted((z, z - s * t)), S['hd'], 'z', 0)


def fins_x(x0, x1, y0, y1, z0, z1, n, t, mat=FIN):
    """n upright fins across x, the air along z"""
    for k in range(n):
        x = x0 + t / 2 + (x1 - x0 - t) * k / (n - 1)
        bare(x, (y0 + y1) / 2, (z0 + z1) / 2, t, y1 - y0, z1 - z0, mat)


STACKS = L['stacks']                                                # every finned stack: dgx-h100-layout.js dgxStacks()


def tower(S, mat=FIN, foot=.045):
    """a tall sink's stack: close level fins, the air along z between them, round a dark core; the gray folded strip down either side of
    the front and rear faces, as the rear figure shows them"""
    x, z, w, d, y0, y1, n, t = (S[k] for k in ('x', 'z', 'w', 'd', 'y0', 'y1', 'n', 't'))
    for k in range(n):
        bare(x, y0 + t / 2 + (y1 - y0 - t) * k / (n - 1), z, w, t, d, mat)
    bare(x, (y0 - foot + y1 - .010) / 2, z, w - .10, y1 - .010 - y0 + foot, d - .06, 'Tray fin shade')
    a, b = L['fins']['band']
    for sx in (-1, 1):
        for sz in (-1, 1):
            bare(x + sx * (a + b) / 2, (y0 + y1) / 2, z + sz * (d / 2 - .002), b - a, y1 - y0 - .004, .020, 'Tray fin band')


def comb(S, mat=FIN):
    """a sink of upright fins with open tops, the air along z"""
    fins_x(S['x'] - S['w'] / 2, S['x'] + S['w'] / 2, S['y0'], S['y1'], S['z'] - S['d'] / 2, S['z'] + S['d'] / 2, S['n'], S['t'], mat)


def combs(kind, x, z):
    for S in STACKS:
        if S['kind'] == kind and abs(S['x'] - x) < .01 and abs(S['z'] - z) < .4:
            comb(S)


def row(x0, x1, n, f):
    for k in range(n):
        f(x0 + (x1 - x0) * k / max(1, n - 1))


def emboss(x0, x1, z0, z1, y, h=.010, r=.09):
    """the long rounded swage pressed into a beam: a raised ring, drawn as its bright edge"""
    plate(rect(x0, x1, z0, z1, r, pick(4, 8)), [rect(x0 + .022, x1 - .022, z0 + .022, z1 - .022, r - .02, pick(4, 8))], y - .004, y + h, ST, 'y', .006, n=1)


def caps(x, z, w, d, y, n, mat=TAN):
    """small parts round a package's edge"""
    for k in range(n):
        u = (k + .5) / n - .5
        for s in (-1, 1):
            bare(x + u * w, y + .006, z + s * (d / 2 + .02), .022, .014, .013, mat)
            bare(x + s * (w / 2 + .02), y + .006, z + u * d, .013, .014, .022, mat)


def scatter(rng, n, x0, x1, z0, z1, y, skip=lambda x, z: False):
    """small parts strewn over a stretch of board, none touching another"""
    put = []
    for _ in range(n * 4):
        if len(put) >= n:
            break
        x, z, t = rng.uniform(x0, x1), rng.uniform(z0, z1), rng.random()
        w, h, d, m = (.024, .014, .013, TAN) if t < .58 else (.045, .020, .040, CHIP) if t < .85 else (.052, .036, .052, IND)
        if skip(x, z) or any(abs(x - a) < (w + b) / 2 + .008 and abs(z - c) < (d + e) / 2 + .008 for a, b, c, e in put):
            continue
        put.append((x, w, z, d))
        bare(x, y + h / 2 - .001, z, w, h, d, m)


# --------------------------------------------------------------------------------------------------------------- chassis
CUT = .45                                                           # the near wall ends level with the supplies, as a section


def chassis():
    at('base', 'chassis')
    box(-W / 2, W / 2, 0, .03, ZB + .02, ZF - .05, ST, b=.004)
    plate(rect(ZB + .02, ZF - .05, .0, H), [], -W / 2, -W / 2 + .03, ST, 'x', .004)
    plate(rect(ZB + .02, ZF - .05, .0, CUT), [], W / 2 - .03, W / 2, ST, 'x', .004)
    box(-W / 2 + .015, -W / 2 + .14, H - .025, H - .002, ZB + .02, ZF - .05, ST, b=.004)            # the far wall's folded top edge
    for y in (.468, 1.372):                                                                        # the rails the two trays slide on, along the far wall
        box(-W / 2 + .02, -W / 2 + .10, y - .010, y + .010, ZB + .1, ZM - .05, ST, b=.003)


def near_side():
    at('near', 'near side wall')
    plate(rect(ZB + .02, ZF - .05, CUT, H), [], W / 2 - .03, W / 2, ST, 'x', .004)
    box(W / 2 - .14, W / 2 - .015, H - .025, H - .002, ZB + .02, ZF - .05, ST, b=.004)
    side_duct(1, 'near')
    air_dam(1, 'near')


# ---------------------------------------------------------------------------------------------------------------- front
FAN = [(x, y) for y in L['fanY'] for x in L['fanX']]
FW, FH = L['fanW'], .962


def front():
    at('front', 'front panel')
    holes = [rect(x - FW / 2 - .006, x + FW / 2 + .006, y - FH / 2 - .006, y + FH / 2 + .006, .05) for x, y in FAN]
    # one black panel with an opening for every module, and the drive bays' and the console's under them
    holes += [rect(-2.075, -.475, .075, .455, .02), rect(.475, 2.075, .075, .455, .02), rect(-.462, .462, .065, .460, .02)]
    plate(rect(-2.13, 2.13, .005, H - .012, .01), holes, ZF - .10, ZF - .045, FANB, 'z', .006)
    for s in (-1, 1):
        box(s * 2.125, s * 2.16, .045, H - .04, ZF - .5, ZF - .052, FANB, b=.004)
    for i, (x, y) in enumerate(FAN):
        at('front', f'fan module {i + 1} front')
        fan_front(x, y)
    drives()
    console()
    ears()


def fan_front(x, y):
    z = ZF - .03
    win = [rect(x + s * .080, x + s * .428, y - .440, y + .440, .075, pick(2, 6)) for s in (-1, 1)]
    # the module's molded front: a rounded frame, a deep opening either side of the middle web
    plate(rect(x - FW / 2, x + FW / 2, y - FH / 2, y + FH / 2, .05, pick(2, 6)), win, z - .085, z, FANB, 'z', .012)
    for s in (-1, 1):                                                                              # the step inside each opening, where the mesh sits
        plate(rect(x + s * .070, x + s * .438, y - .448, y + .448, .075, pick(1, 6)), [rect(x + s * .102, x + s * .408, y - .418, y + .418, .050, pick(2, 6))], z - .078, z - .058, FANB, 'z', .003, both=HD, n=1)
        sheet('fan', *sorted((x + s * .098, x + s * .412)), y - .422, y + .422, z - .062)
        for sy in (-1, 1):                                                                        # the bright posts seen in the window's outer corners
            lathe([(.017, 0), (.017, .040), (.011, .046)], SCS, (x + s * .368, y + sy * .372, z - .118), 'z', pick(8, 18))
    # the grip bar: a champagne strap bowed out over the web, its lower end bent back into the frame, and the short latch piece over its top
    t = .016
    bow = [(z - .012, y - .455), (z + .006, y - .452), (z + .046, y - .345), (z + .046, y + .335), (z + .046 - t, y + .335), (z + .046 - t, y - .340), (z - .012, y - .436)]
    plate(round_poly(bow, [0, .012, .05, .006, .006, .04, 0], pick(3, 7)), [], x - .0515, x + .0515, CHAMP, 'x', .003, n=pick(1, 3))
    top = [(z + .044, y + .360), (z + .010, y + .448), (z - .012, y + .455), (z - .012, y + .430), (z + .026, y + .352)]
    plate(round_poly(top, [.006, .012, 0, 0, .004], pick(2, 5)), [], x - .0515, x + .0515, CHAMP, 'x', .003, n=pick(1, 3))
    bare(x, y + .347, z + .012, .060, .020, .044, GASK)                                             # the latch's dark foot between them
    plate(disc(x + .438, y + .430, .0125, pick(12, 24)), [], z - .006, z + .003, 'Tray port light red', 'z', 0)


def drives():
    for i, x in enumerate(L['driveX']):
        for j, y in enumerate(L['driveY']):
            at('front', f'U.2 drive {i * 2 + j + 1} carrier')
            z = ZF - .035
            plate(rect(x - .378, x + .378, y - .083, y + .083, .022), [rect(x - .312, x + .312, y - .049, y + .049, .008)], z - .10, z, FANB, 'z', .007)
            box(x - .320, x + .320, y - .056, y + .056, z - .13, z - .062, GASK, b=0)               # the dark grille's floor
            n = pick(17, 23)
            for k in range(n):                                                                     # upright ribs, their bright ends along both edges of the opening
                bare(x - .296 + k * .592 / (n - 1), y, z - .048, .0120, .100, .040, FANB)
                for s in (-1, 1):
                    bare(x - .296 + k * .592 / (n - 1), y + s * .043, z - .034, .0045, .016, .020, CGRY)
            at('base', f'U.2 drive {i * 2 + j + 1}')
            box(x - .36, x + .36, y - .072, y + .072, 3.40, ZF - .13, PSU, b=.006)


def console():
    at('front', 'console board')
    z = ZF - .035
    usb = [(-.343, .178), (-.157, .178)]
    vga = (.254, .178)
    plate(rect(-.455, .455, .072, .450, .012), [rect(x - .062, x + .062, y - .026, y + .026, .004) for x, y in usb] + [rect(vga[0] - .070, vga[0] + .070, vga[1] - .036, vga[1] + .036, .016)], z - .07, z, FANB, 'z', .005)
    box(-.464, .464, .062, .462, z - .095, z - .062, GASK, b=0)
    for x, y in usb:
        plate(rect(x - .066, x + .066, y - .030, y + .030, .006), [rect(x - .054, x + .054, y - .019, y + .019, .003)], z - .065, z + .010, CAGE, 'z', .003, n=1)
        bare(x, y + .006, z - .038, .084, .010, .052, CWHT)
    x, y = vga
    plate(rect(x - .100, x + .100, y - .056, y + .056, .030), [rect(x - .064, x + .064, y - .030, y + .030, .014)], z - .02, z + .014, SCS, 'z', .006)
    plate(rect(x - .0665, x + .0665, y - .0325, y + .0325, .0145), [], z - .065, z + .006, CHIP, 'z', .002)
    for dy in (.014, 0, -.014):                                                                     # fifteen contacts in three rows
        for k in range(5):
            bare(x - .043 + k * .0205 + (.005 if dy == 0 else 0), y + dy, z + .0065, .0065, .0065, .003, SCS)
    lathe([(.040, 0), (.040, .006), (.030, .009), (.030, .002)], FANB, (.0, y, z - .001), 'z', pick(16, 32))                                    # the temperature sensor's hood
    bare(0, y - .022, z + .0065, .022, .006, .010, CWHT)
    for s in (-1, 1):
        screw(s * .386, .352, z, .028, .010, SCB, 'z')
        hole(s * .280, .352, z, .021, GASK, 'z', .0012)


def ears():
    E = L['ears']
    for s, ex in zip((-1, 1), E['x']):
        at('front', f'rack ear {"left" if s < 0 else "right"}')
        x, w = ex * 10, E['w'] * 10
        plate(rect(x - w / 2, x + w / 2, .004, H - .004, .008), [], ZF - .05, ZF - .015, CHAMP, 'z', .005)
        box(*sorted((s * 2.150, s * 2.215)), .035, H - .03, ZF - .7, ZF - .04, ST, b=.004)               # its flange along the chassis wall
        sx = s * L['screws']['x'][1] * 10
        for dy in L['screws']['dy']:
            y = H / 2 + dy * 10
            lathe([(.062, 0), (.062, .004), (.050, .007)], PSU, (sx, y, ZF - .0165), 'z', pick(20, 36))   # washer
            lathe([(.044, 0), (.044, .018), (.034, .027), (.012, .027), (.012, .019)], SCS, (sx, y, ZF - .011), 'z', pick(16, 32))
        if s > 0:
            for k, dy in enumerate(L['controls']['dy']):
                y = H / 2 + dy * 10
                if k < 2:
                    lathe([(.040, 0), (.040, .005), (.031, .007), (.031, .003), (.028, .010)], CHAMP, (sx, y, ZF - .0165), 'z', pick(16, 32))
                else:
                    plate([(sx - .022, y - .018), (sx + .022, y - .018), (sx, y + .020)], [], ZF - .0165, ZF - .0135, GASK, 'z', 0)


def fan_bodies():
    """the twelve fan modules behind the front: square housings with a round bore, struts and two motor hubs. The rotors are the page's own"""
    z0, z1, R = ZM + .22, ZF - .13, L['fanRotorR'] + .025
    at('base', 'fan cage')
    for a, b in zip(L['fanY'], L['fanY'][1:]):                                                       # the two shelves the modules slide in on
        box(-2.135, 2.135, a + .4775, b - .4775, z0 + .03, ZF - .12, FANB, b=.004)
    box(-2.135, 2.135, L['fanY'][0] - .492, L['fanY'][0] - .480, z0 + .03, ZF - .12, FANB, b=0)          # and the bay's black floor, seen through the lowest guards
    for i, (x, y) in enumerate(FAN):
        at('base', f'fan module {i + 1}')
        n = pick(24, 64)
        for a, b in ((z0, 3.46), (3.64, ZF - .22)):                                          # two frames, one behind the other
            plate(rect(x - FW / 2 + .01, x + FW / 2 - .01, y - .478, y + .478, .03), [disc(x, y, R, n)], a, b, FANB, 'z', .006, n=1)
        for s in (-1, 1):                                                                             # the module's side walls between them
            box(x + s * (FW / 2 - .030), x + s * (FW / 2 - .012), y - .46, y + .46, 3.45, 3.65, FANB, b=0)
            box(*sorted((x + s * (FW / 2 - .034), x + s * (FW / 2 - .014))), y - .47, y + .47, ZF - .23, ZF - .10, FANB, b=0)
        for zr in L['fanRotorZ']:                                                                     # a motor hub behind each rotor, on three struts
            lathe([(.15, zr - .16), (.15, zr - .07), (.13, zr - .055)], FANB, (x, y, 0), 'z', pick(16, 36))
            for k in range(3):
                a = pi / 6 + k * 2 * pi / 3
                c, s_ = cos(a), sin(a)
                P = np.array([(x + r * c - o * s_, y + r * s_ + o * c, zz) for r in (.13, R + .02) for o in (-.014, .014) for zz in (zr - .145, zr - .115)])
                solid(P, [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)], FANB)


# ------------------------------------------------------------------------------------------------------------- midplane
def midplane():
    at('base', 'midplane')
    fx, fy = L['fanX'], L['fanY']
    # openings in front of the fans, one a module (the middle row's gives way to the GPU tray's connector band)
    op = [rect(x - .435, x + .435, 1.655 if k == 1 else .77 if k == 0 else y - .43, 1.36 if k == 0 else y + .43, .05) for k, y in enumerate(fy) for x in fx]
    plate(rect(-2.155, 2.155, .035, 3.47, .02), op, ZM - .015, ZM + .015, VB, 'z', .004)
    for x in L['pwrStileX']:
        box(x - .045, x + .045, .06, 1.53, ZM - .028, ZM - .0145, CU, b=.003)
    mid = lambda x, y, w, h=.18: box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, ZM - .080, ZM - .014, CBLK, b=.006)
    for x in L['connX']:
        mid(x, 1.545, .40)
    for x in L['gpuPwrX']:
        mid(x, 1.545, .20 if x else .28)
    for x in L['sigX']:
        mid(x, 1.545, .18, .12)
    for x in L['mbPcieX']:
        mid(x, .635, .36)
    for x in L['mbPwrX']:
        mid(x, .635, .18)
    for x in L['nvmeX']:
        mid(x, .635, .20)
    at('base', 'drive backplane')
    box(-2.1, 2.1, .028, .47, 3.37, 3.405, VB, b=.003)
    for x in L['driveX']:
        for y in L['driveY']:
            bare(x, y, 3.400, .30, .06, .05, CBLK)
    for s in (-1, 1):                                                                              # flat cables from the backplane to the midplane (representative)
        for y in (.32, .40):
            box(s * .60 - .13, s * .60 + .13, y - .006, y + .006, ZM + .01, 3.38, CABLE, b=.002)


# ------------------------------------------------------------------------------------------------------------- supplies
def supplies():
    for i, x in enumerate(L['psuX']):
        at('base', f'power supply {i + 1}')
        box(x - .345, x + .345, .029, .432, ZR + .055, ZB + 2.40, PSU, b=.008)
        box(x - .20, x + .20, .070, .15, ZB + 2.38, ZB + 2.70, CBLK, b=.004)                          # card edge into the distribution board
        n = pick(5, 9)
        for k in range(n):                                                                         # louvres along the case, seen at the section
            bare(x + .345, .24, ZB + .5 + k * 1.6 / (n - 1), .004, .18, .03, GASK)
        at('rear', f'power supply {i + 1} rear')
        supply_rear(x)
    at('base', 'power distribution')
    box(-2.1, 2.1, .029, .075, ZB + 2.5, ZB + 3.0, VB, b=.003)
    for x, sx in zip(L['busX'], L['pwrStileX']):
        box(x - .07, x + .07, .074, .135, ZB + 2.75, ZM - .05, CU, b=.006)
        box(sx - .05, sx + .05, .08, .56, ZM - .092, ZM - .026, CU, b=.004)


def supply_rear(x):
    z = ZR - .010                                                                                  # the supplies stand a hair behind the trays' sheets
    ix, iy = L['inlet']
    x0, x1, y0, y1 = x - .348, x + .348, .032, .436
    # frame, then the pierced panel either side of the inlet
    plate(rect(x0, x1, y0, y1, .006), [rect(x + s * .186, x + s * .322, y0 + .068, y1 - .022) for s in (-1, 1)], z, z + .068, ST, 'z', .003, n=1)
    for s in (-1, 1):
        sheet('vent', *sorted((x + s * .180, x + s * .328)), y0 + .062, y1 - .016, z + .006, -1)
        bare(x + s * .254, (y0 + y1) / 2 + .02, z + .052, .150, .335, .004, GASK)
    # the C20 inlet: a black block with a recess, its three blades
    plate(rect(x + ix - .172, x + ix + .172, iy - .140, iy + .140, .008), [rect(x + ix - .128, x + ix + .128, iy - .092, iy + .098, .030)], z - .016, z + .004, 'Tray supply black', 'z', .006)
    plate(rect(x + ix - .132, x + ix + .132, iy - .097, iy + .103, .030), [], z - .002, z + .003, GASK, 'z', 0)
    for dx, dy in ((0, .048), (-.062, -.028), (.062, -.028)):
        bare(x + ix + dx, iy + dy, z - .006, .046, .013, .010, SCS)
    plate(rect(x - .232, x + .232, .050, .098, .023), [], z - .030, z + .002, 'Tray supply black', 'z', .006)     # the pull grip
    lx = x - .337                                                                                  # the release latch
    plate(rect(lx - .022, lx + .022, .165, .325, .012), [], z - .034, z + .010, GRN, 'z', .006)
    for y in (.385, .315):
        plate(disc(x + .335, y, .009, pick(10, 20)), [], z - .003, z + .002, 'Tray link light', 'z', 0)


# ------------------------------------------------------------------------------------------------------ motherboard tray
def motherboard_tray():
    at('base', 'motherboard tray pan')
    box(-2.135, 2.135, .482, .508, ZR + .03, ZT, ST, b=.003)
    plate(rect(ZR + .03, ZT, .483, 1.345), [], -2.135, -2.110, ST, 'x', .004)
    plate(rect(ZR + .03, ZT, .483, .600), [], 2.110, 2.135, ST, 'x', .004)                            # cut down on the near side, like the chassis
    box(-2.13, -2.05, 1.327, 1.343, ZR + .1, ZT - .02, ST, b=.003)
    at('base', 'motherboard')
    y0, y1 = MY - .040, MY
    box(-2.095, 2.095, y0, y1, -4.40, .14, PCB, b=.003)
    box(-2.095, 2.095, y0, y1, .16, ZM - .155, PCB, b=.003)
    for x in (-2.03, 2.03):
        for z in (-4.2, -2.62, .86, 1.93):
            screw(x, y1, z, .030, .014)
    for x, z in ((-.05, -.30), (0, 1.15), (-1.95, .05), (1.95, .05)):
        screw(x, y1, z, .030, .014)
    cpus()
    dimms()
    headers()
    at('base', 'board connectors')
    # the black row under the first beam that joins the two boards (in line with the figure's), and the row at the midplane
    for a, b in ((.77, 1.28), (1.456, 1.86)):
        for s in (-1, 1):
            box(s * a, s * b, y1 - .002, y1 + .20, .02, .27, CBLK, b=.008)
    for x in (-.40, .40):
        box(x - .10, x + .10, y1 - .002, y1 + .20, .10, .27, CBLK, b=.008)
    for x, w in [(q, .36) for q in L['mbPcieX']] + [(q, .18) for q in L['mbPwrX']] + [(q, .20) for q in L['nvmeX']]:
        box(x - w / 2, x + w / 2, y1 - .002, y1 + .155, ZM - .205, ZM - .076, CBLK, b=.006)
        n = int(w / .06)
        for k in range(n):
            bare(x - w / 2 + (k + .5) * w / n, y1 + .155, ZM - .14, .022, .003, .085, GASK)
    for s in (-1, 1):
        box(s * 1.62, s * 1.82, y1 - .002, y1 + .045, -.12, -.05, CWHT, b=.004)
        for k in range(5):                                                                         # small gray finned connectors by the walls (figure, z .9 to 1.2)
            bare(s * (1.955 + k * .024), y1 + .062, 1.02, .010, .10, .34, CGRY)
        box(s * 1.94, s * 2.065, y1 - .001, y1 + .02, .84, 1.20, CGRY, b=.003)
    switches()
    network_modules()
    frames()
    densilink()
    cage_bay()
    risers()
    rear_baffle()


def cpus():
    for i, x in enumerate(L['cpuX']):
        z, s = L['cpuZ'], 1 if x > 0 else -1
        at('base', f'CPU {i + 1}')
        box(x - .35, x + .35, MY - .001, MY + .030, z - .48, z + .48, CBLK, r=.02, b=.004)              # socket
        plate(rect(x - .345, x + .345, z - .47, z + .47, .02), [rect(x - .29, x + .29, z - .39, z + .39)], MY + .029, MY + .046, LID, 'y', .003)
        box(x - .28, x + .28, MY + .029, MY + .052, z - .38, z + .38, LID, r=.02, b=.004)
        at('base', f'CPU {i + 1} heat sink')
        zc, hw, hd = z - .05, .405, .61
        # its plan is a plus: the four corners are cut back round the posts of its captive screws
        plus = [(x - hw + .02, zc - .385), (x - .24, zc - .385), (x - .24, zc - hd), (x + .24, zc - hd), (x + .24, zc - .385), (x + hw - .02, zc - .385),
                (x + hw - .02, zc + .385), (x + .24, zc + .385), (x + .24, zc + hd), (x - .24, zc + hd), (x - .24, zc + .385), (x - hw + .02, zc + .385)]
        box(x - hw, x + hw, MY + .051, MY + .100, zc - hd, zc + hd, LID, r=.03, b=.006)
        n = pick(20, 44)
        for k in range(n):
            fx = x - .372 + k * .744 / (n - 1)
            half = .375 if abs(fx - x) > .232 else .60
            bare(fx, MY + .355, zc, pick(.013, .0075), .515, half * 2, FIN)
        plate(plus, [], MY + .610, MY + .634, FIN, 'y', .005)                                          # the flat lid over the fins
        box(*sorted((x + s * .235, x + s * .365)), MY + .632, MY + .652, zc - .37, zc + .37, FIN, b=.005)     # the ledge along its outer side
        for sx in (-1, 1):
            for sz in (-1, 1):
                px, pz = x + sx * .318, zc + sz * .498
                lathe([(.034, MY + .098), (.034, MY + .44), (.026, MY + .45), (.026, MY + .48), (.040, MY + .485), (.040, MY + .52), (.030, MY + .53), (.012, MY + .53), (.012, MY + .515)], SCS, (px, 0, pz), 'y', pick(10, 28))
                box(px - .072, px + .072, MY + .095, MY + .13, pz - .072, pz + .072, LID, r=.02, b=.004)
        at('base', f'CPU {i + 1} regulators')
        for k in range(5):
            vx, vz = x + s * (L['cpuVrmX'][0] + k * .09), L['cpuZ'] + L['cpuVrmDZ']
            cbox(vx, MY + .030, vz, .070, .062, .070, IND, b=.007)
            bare(vx, MY + .008, vz + .055, .05, .018, .025, CHIP)


def dimms():
    p, ln, z = L['dimmPitch'], L['dimmLen'], L['cpuZ']
    for b, bx in enumerate(L['bankX']):
        for q in range(8):
            x = bx + (q - 3.5) * p
            at('base', f'DIMM bank {b + 1}')
            box(x - .021, x + .021, MY - .001, MY + .062, z - ln / 2 - .05, z + ln / 2 + .05, CBLK, b=.004)
            bare(x, MY + .185, z, .0125, .290, ln, CHIP)                                             # the module: near black, its bare top edge tan
            bare(x, MY + .3315, z, .0145, .008, ln - .03, EDGE)
            for s in (-1, 1):
                if not HD and not (b == 3 and q == 7 and s == 1):                                    # only the outermost module's side can be seen: the others' memory is one low block a half
                    for half in (-1, 1):
                        bare(x + s * .0105, MY + .205, z + half * .359, .009, .165, .586, 'Tray inductor')
                    continue
                for u in range(5):
                    for half in (-1, 1):
                        bare(x + s * .0105, MY + .205, z + half * (.115 + u * .122), .009, .165, .098, 'Tray inductor')
                bare(x + s * .0095, MY + .20, z, .007, .10, .075, CHIP)
                # the slot's end latches, up and closed
                plate(rect(z + s * (ln / 2 + .004), z + s * (ln / 2 + .052), MY + .055, MY + .315, .012, 2), [], x - .0145, x + .0145, CBLK, 'x', .003, n=1)


def header(x0, x1, z):
    """a slim gray pin header standing on its two end posts; the lanes run under it"""
    box(x0, x1, MY + .046, MY + .125, z - .030, z + .030, CGRY, b=.004)
    for x in (x0 + .03, x1 - .03):
        box(x - .02, x + .02, MY - .001, MY + .05, z - .02, z + .02, CGRY, b=.002)
    n = max(3, int((x1 - x0) / pick(.062, .031)))
    for k in range(n):
        bare(x0 + (k + .5) * (x1 - x0) / n, MY + .1255, z, .014, .006, .036, GASK)


def headers():
    at('base', 'pin headers')
    for a, b, z in ((1.135, 1.89, -.46), (.55, 1.46, -.575), (.03, .50, -.575), (-.875, -.12, -.46), (-1.90, -.57, -.575), (.80, 1.70, -2.615), (-1.59, -.84, -2.615)):
        header(a, b, z)
    at('base', 'board parts')
    # what else the figure shows on the motherboard: loose rows of small parts, a round cell, two white connectors
    rng = np.random.default_rng(8)
    for x0, x1, z0, z1, n in ((-1.95, -1.55, -.45, -.18, 14), (1.55, 1.95, -.38, -.18, 12), (-.58, .58, -2.62, -2.30, 26), (.80, 1.75, -2.53, -2.40, 14), (-1.85, -.80, -2.53, -2.40, 14), (-.05, .05, .40, .85, 6), (-.20, .20, 1.95, 2.25, 0)):
        scatter(rng, pick(n, n * 2), x0, x1, z0, z1, MY)
    lathe([(.105, 0), (.105, .030), (.096, .036), (.096, .030), (.090, .032)], SCS, (-1.42, MY - .001, -.22), 'y', pick(20, 40))
    for x, z in ((.55, -4.05), (-1.62, -2.78)):
        box(x - .05, x + .05, MY - .001, MY + .055, z - .05, z + .05, CWHT, b=.004)


def switches():
    for i, x in enumerate(L['pcieX']):
        at('base', f'PCIe switch {i + 1}')
        z = L['pcieZ']
        box(x - .15, x + .15, MY - .001, MY + .030, z - .15, z + .15, CHIP, b=.003)
        caps(x, z, .30, .30, MY, 5)
        box(x - .285, x + .285, MY + .029, MY + .056, z - .182, z + .182, FIN, r=.012, b=.004)
        combs('pcie', x, z)
        for sx in (-1, 1):
            for sz in (-1, 1):
                screw(x + sx * .246, MY + .056, z + sz * .140, .020, .016)
                bare(x + sx * .246, MY + .015, z + sz * .140, .02, .032, .02, SCS)


def network_modules():
    ny, w, d, z = L['ny'], L['modW'], L['modD'], L['modZ']
    for m, mx in enumerate(L['modX']):
        at('base', f'network module {m + 1}')
        for s in (-1, 1):
            for dz in (-.36, .36):
                box(mx + s * .36 - .25, mx + s * .36 + .25, MY - .001, ny - .024, z + dz - .05, z + dz + .05, CBLK, b=.004)
        box(mx - w / 2, mx + w / 2, ny - .025, ny, z - d / 2, z + d / 2, PCB, r=.02, b=.003)
        for s in (-1, 1):
            for sz in (-1, 1):
                screw(mx + s * (w / 2 - .035), ny, z + sz * (d / 2 - .035), .018, .012, SCB)
        for k, dx in enumerate(L['cxDX']):
            at('base', f'ConnectX-7 {m * 4 + k + 1}')
            x = mx + dx
            box(x - .125, x + .125, ny - .001, ny + .022, z - .125, z + .125, CHIP, b=.003)
            box(x - .10, x + .10, ny + .021, ny + .034, z - .10, z + .10, LID, b=.003)
            box(x - .190, x + .190, ny + .033, ny + .062, z - .455, z + .455, FIN, r=.01, b=.004)
            # the tall middle block: a close stack under a slotted top; the coarse comb either end
            # (the figure: folded fins, so the top reads as a plate with fine lines, cut back at two of its corners)
            top = [(x - .188, z - .285), (x + .080, z - .285), (x + .080, z - .185), (x + .188, z - .185), (x + .188, z + .285), (x - .080, z + .285), (x - .080, z + .185), (x - .188, z + .185)]
            plate([(a, b) for a, b in top], [], ny + .418, ny + .430, FIN, 'y', .003, n=1)
            if HD:                                                                                # the page draws them itself (dgxNicTops, fin-faces.js)
                row(x - .142, x + .142, 11, lambda fx: bare(fx, ny + .4303, z, .0045, .0012, .36, PSU))
            fins_x(x - .184, x + .184, ny + .061, ny + .419, z - .280, z + .280, pick(9, 14), pick(.018, .014))
            combs('nic', x, z)
        for s in (-1, 1):
            for dz in (-.40, .40):                                                                # the module's four screws stand up between the end sinks' fins
                lathe([(.030, ny + .055), (.030, ny + .335), (.026, ny + .35), (.012, ny + .35), (.012, ny + .335)], SCS, (mx + s * .5925, 0, z + dz), 'y', pick(10, 24))


def frames():
    top = 1.315
    at('base', 'rear frame')
    # the frame behind the DIMMs: a channel right across, and the open bay round the cages reaching back to the rear
    z0, z1 = -2.52, -2.26
    plate(rect(-2.12, 2.12, z0, z1, .01), [], top - .012, top, ST, 'y', .004)
    for z in (z0 + .008, z1 - .008):
        box(-2.12, 2.12, top - .115, top - .004, z - .008, z + .008, ST, b=.003)
    for x in (-2.100, 2.100):
        box(x - .014, x + .014, .500, top - .005, z0 + .01, z1 - .01, ST, b=.003)
    for s in (-1, 1):
        x = s * .595
        box(x - .035, x + .035, top - .012, top + .001, ZR + .04, z0 + .02, ST, b=.004)
        box(*sorted((s * .625, s * .638)), 1.06, top - .004, ZR + .04, z0 + .02, ST, b=.003)
        row(-4.25, -2.75, pick(5, 9), lambda z, x=x: hole(x, top + .001, z, .010))
        plate(round_poly([(s * .57, z0 + .01), (s * .30, z0 + .01), (s * .57, z0 - .20)], .03, 3), [], top - .0115, top - .001, ST, 'y', .002)   # the gusset in the bay's corner
    row(-1.95, 1.95, pick(14, 22), lambda x: hole(x, top, z0 + .04, .011))
    row(-.55, .55, 5, lambda x: hole(x, top, z1 - .05, .010))
    for x in (-1.72, -.70, .70, 1.72):
        screw(x, top, -2.36, .028, .010)
    at('base', 'steel beams')
    for a, b in ((.25, .75), (2.00, ZT - .02)):
        # a folded channel with a long swage and a row of small holes along each edge
        plate(rect(-2.12, 2.12, a, b, .02), [], top - .014, top + .004, ST, 'y', .005)
        for z in (a + .010, b - .010):
            box(-2.12, 2.12, top - .150, top - .005, z - .010, z + .010, ST, b=.004)
        emboss(-1.93, 1.93, (a + b) / 2 - .14, (a + b) / 2 + .14, top + .003)
        for x in (-2.100, 2.100):
            box(x - .014, x + .014, .500, top - .008, a + .02, b - .02, ST, b=.004)
        for z in (a + .035, b - .035):
            for c in (-1.55, -.72, .0, .72, 1.55):
                row(c - .16, c + .16, pick(4, 5), lambda x, z=z: hole(x, top + .004, z, .011))


def densilink():
    D = L['densi']
    r = D['r']
    for i, P in enumerate(D['linesHd'] if HD else D['lines']):
        at('base', f'DensiLink cable {i + 1}')
        P = np.array(P)
        s = 1 if i > 1 else -1
        # a round jacket most of the way; at the cages it opens out flat, as the figure shows
        cut = next(k for k, p in enumerate(P) if p[2] < -2.72 and k > len(P) // 2)
        tube(P[:cut + 1] if HD else np.vstack([P[:cut:2], P[cut:cut + 1]]), r, TEAL, bend=0, n=pick(12, 24))
        tail = [tuple(p) for p in P[cut - 1:]]
        z_a, z_b = tail[0][2], tail[-1][2]
        f = lambda q: max(0., min(1., (z_a - q) / (z_a - z_b)))
        strap(tail, lambda q: .092 + .112 * f(q) ** .7, lambda q: .082 - .050 * f(q), TEAL, bend=0, b=.012)
        x, y, z = P[0]
        box(x - .10, x + .10, L['ny'] - .001, y + .055, z - .015, z + .035, CBLK, b=.006)                   # its head on the module's rear edge
        if i in (0, 3):                                                                           # clips on the DIMM bank's side hold the pair
            for zz in (-1.0, -1.85):
                box(*sorted((s * 2.026, s * 2.034)), .60, 1.02, zz - .02, zz + .02, CBLK, b=.001)
                box(*sorted((s * 2.026, s * 2.110)), 1.003, 1.015, zz - .02, zz + .02, CBLK, b=.002)
        Q = np.array(D['lines'][i])
        for want in ((-.10,) if i in (1, 2) else (-.02,)):                                           # white ties near where the pair parts, as in the figure
            k = int(np.argmin(np.abs(Q[:len(Q) // 3, 2] - want)))
            t = Q[k + 1] - Q[k - 1]; t /= np.linalg.norm(t)
            tube([Q[k] - t * .016, Q[k] + t * .016], r + .008, CWHT, n=pick(12, 24))


def cage_bay():
    cy = L['cageY']
    base = cy - OS['cageH'] / 2
    at('base', 'cage board')
    box(-.555, .555, base - .036, base - .020, ZR + .05, -3.16, PCB, b=.002)
    for s in (-1, 1):
        for z in (-4.25, -3.24):
            lathe([(.022, MY - .001), (.022, base - .030)], SCS, (s * .515, 0, z), 'y', pick(8, 16))
    for i, x in enumerate(L['cageX']):
        at('base', f'OSFP cage {i + 1}')
        z0, z1 = ZR + .04, -3.30
        w, h = OS['cageW'], OS['cageH']
        box(x - .124, x + .124, cy + h / 2 - .001, cy + h / 2 + .031, ZR + .03, z0 + .115, MOLD, b=0)              # black over the mouth, where the vents above look down on it
        plate(rect(x - w / 2, x + w / 2, cy - h / 2, cy + h / 2, .003), [rect(x - OS['innerW'] / 2, x + OS['innerW'] / 2, cy - OS['innerH'] / 2, cy + OS['innerH'] / 2, .002)], z0, z1, CAGE, 'z', .002, n=1)
        box(x - .10, x + .10, base - .021, base + .002, z0 + .1, z1 - .01, CAGE, b=.001)
        box(x - .118, x + .118, cy - .068, cy + .068, z1 - .02, z1 + .03, CBLK, b=.004)
        # plain lids on the cage with a seam between, as the figure's
        for a, b in ((-4.310, -4.02), (-4.005, z1 - .02)):
            box(x - .108, x + .108, cy + h / 2 - .001, cy + h / 2 + .030, a, b, FIN, b=.004)
        bare(x, cy + h / 2 + .031, -4.16, .222, .006, .02, SCS)
    at('base', 'cage bay parts')
    for s in (-1, 1):                                                                              # black leads from the cages down to the board (figure)
        for a, b, z in ((.31, .47, -3.05), (.20, .10, -2.98)):
            tube([(s * a, cy + .055, -3.285), (s * (a * .6 + b * .4), cy + .14, z), (s * b, cy + .04, -2.80), (s * b, MY + .06, -2.72)], .022, CABLE, bend=.10, n=pick(8, 16))
            box(s * b - .06, s * b + .06, MY - .001, MY + .07, -2.76, -2.68, CWHT, b=.003)
    box(-.12, .12, MY - .001, MY + .05, -3.14, -2.90, CBLK, b=.004)
    screw(0, MY + .05, -3.02, .040, .012)


def rear_baffle():
    """a black baffle 15 mm behind the tray's rear panel, open round the cages and the boards: what its hundreds of holes look into. The
    figure shows them nearly black; what stands there is representative"""
    at('base', 'rear baffle')
    s, y = L['storageX'], [q + L['storageDY'] for q in L['cardY']]
    port = lambda xs, yy: rect(min(xs) - .115, max(xs) + .115, yy - .058, yy + .058)
    plate(rect(-2.10, 2.10, MY - .001, 1.301), [rect(-.562, .562, .862, 1.100), port(s[2:], y[0]), port(s[2:], y[1]), port(s[:2], y[0])], ZR + .150, ZR + .158, MOLD, 'z', 0)


def risers():
    for q, (rx, cw) in enumerate(zip(L['riserX'], L['cardW'])):
        side = 'left' if q == 0 else 'right'
        cz, cd = L['cardZ'], L['cardD']
        at('base', f'riser {side}')
        box(rx - .011, rx + .011, MY + .02, 1.325, cz - cd / 2 + .05, cz + cd / 2 + .12, VB, b=.002)
        bare(rx, 1.3265, cz + .04, .0215, .006, cd - .05, EDGE)
        box(rx - .05, rx + .05, MY - .001, MY + .09, cz + .10, cz + cd / 2 + .10, CBLK, b=.004)         # its foot on the motherboard
        for y, n in zip(L['cardY'], (2, 4) if q == 0 else (1, 3)):
            w = cw if n == 4 else .62
            x1 = rx - .075; x0 = x1 - w
            at('base', f'PCIe card slot {n}')
            box(rx - .105, rx - .010, y - .045, y + .055, cz - .42, cz + .56, CBLK, b=.005)            # the riser's slot
            for k in range(pick(22, 46)):                                                              # its pins through the riser, and a few small parts by them
                for dy in (-.022, .022):
                    bare(rx + .0125, y + dy, cz - .38 + k * .90 / (pick(22, 46) - 1), .005, .012, .012, 'Tray solder pins')
            for k in range(7 if y + .12 < 1.32 else 0):
                box(rx + .0105, rx + .022, y + .085, y + .110, cz - .36 + k * .13, cz - .32 + k * .13, TAN, b=.002)
            box(x0, x1, y - .008, y + .008, cz - cd / 2, cz + (cd / 2 - .17 if n == 4 else cd / 2), PCB, b=.002)
            g = pick(8, 30)
            for k in range(g):
                bare(rx - .112, y, cz - .36 + k * .86 / (g - 1), .014, .0175, .018, GOLD)
            top = y + .008
            if n == 4:                                                                            # the M.2 carrier: a plain board, four screws in it
                for dx in (.40, .72):
                    for dz in (.17, .47):
                        screw(x0 + dx, top, cz - cd / 2 + dz, .026, .008)
                for dx in (.10, w - .10):
                    hole(x0 + dx, top, cz + cd / 2 - .24, .014)
                continue
            card(x0, x1, y, cz, cd, n)


def card(x0, x1, y0, cz, cd, n):
    """a network card: a controller and small parts on the face the figure shows, heat sink and two cages hanging under it"""
    rng = np.random.default_rng(n)
    mid, top, low = (x0 + x1) / 2, y0 + .008, y0 - .008
    box(mid - .085, mid + .085, top - .001, top + .020, cz - .02, cz + .15, CHIP, b=.003)
    caps(mid, cz + .065, .17, .17, top, 4)
    box(mid - .19, mid + .19, low - .034, low + .001, cz - .05, cz + .33, FIN, b=.003)
    fins_x(mid - .185, mid + .185, low - .100, low - .033, cz - .045, cz + .325, 10, .010)
    scatter(rng, pick(34, 90), x0 + .04, x1 - .06, cz - cd / 2 + .46, cz + cd / 2 - .06, top, lambda x, z: abs(x - mid) < .23 and cz - .10 < z < cz + .38)
    for sx in L['storageX']:
        if x0 - .05 < sx < x1 + .05:
            qw, qh, y = QS['cageW'], QS['cageH'], y0 + L['storageDY']
            plate(rect(sx - qw / 2, sx + qw / 2, y - qh / 2, y + qh / 2, .003), [rect(sx - QS['innerW'] / 2, sx + QS['innerW'] / 2, y - QS['innerH'] / 2, y + QS['innerH'] / 2, .002)], ZR + .165, -4.02, CAGE, 'z', .002, n=1)
            box(sx - .095, sx + .095, y - .046, y + .046, -4.12, -4.0195, CBLK, b=.002)


# -------------------------------------------------------------------------------------------------------------- GPU tray
def gpu_tray():
    at('base', 'GPU tray pan')
    box(-2.135, 2.135, DECK - .002, DECK + .024, ZR + .03, ZT, ST, b=.003)
    plate(rect(ZR + .03, ZT, DECK - .001, 3.47), [], -2.135, -2.112, ST, 'x', .004)
    plate(rect(ZR + .03, ZT, DECK - .001, DECK + .10), [], 2.112, 2.135, ST, 'x', .004)
    box(-2.13, -2.03, 3.452, 3.468, ZR + .1, ZT - .02, ST, b=.003)
    for x in (-1.9, 1.9):                                                                          # small holes in the plenum's floor
        for z in (-4.2, -3.35):
            hole(x, DECK + .024, z, .018)
    at('base', 'HGX baseboard')
    box(-2.095, 2.095, GY - .037, GY, -3.06, ZM - .150, PCB, b=.003)
    for x in (-2.03, 2.03):
        for z in (-2.95, -1.6, .35, 1.30):
            screw(x, GY, z, .026, .014)
    for x in (-.84, 0, .84):
        screw(x, GY, -2.98, .036, .022)
    for c in L['gpuX']:                                                                            # the row of small parts along the baseboard's rear edge
        for k in range(8):
            x = c - .27 + k * .077
            cbox(x, GY + .022, -2.965, .058, .046, .075, IND, b=.005)
            bare(x, GY + .007, -3.025, .040, .016, .020, TAN)
        n = pick(5, 9)
        for k in range(n):
            bare(c - .30 + k * .60 / (n - 1), GY + .0065, -.31, .024, .015, .013, TAN)
    at('base', 'GPU tray connectors')
    for x, w in [(q, .40) for q in L['connX']] + [(q, .20 if q else .28) for q in L['gpuPwrX']] + [(q, .18) for q in L['sigX']]:
        box(x - w / 2, x + w / 2, GY - .002, GY + .165, ZM - .205, ZM - .076, CBLK, b=.006)
    z0, z1 = L['strapZ']
    for x in L['gpuPwrX']:
        w = .22 if x else .26
        box(x - w / 2, x + w / 2, GY - .001, GY + .012, z0, z1, CU, b=.002)
    for i, (x, z, w) in enumerate(L['ibcs']):
        at('base', f'bus converter {i + 1}')
        m = FIN if x == 0 else 'Tray fin black'
        box(x - w / 2, x + w / 2, GY + .011, GY + .110, z - .18, z + .18, CHIP, b=.006)
        p = .30 if x == 0 else w / 2 - .01                                                           # the middle pair's plate reaches past the converter, with its screws, as the figure shows through the lid's opening
        box(x - p, x + p, GY + .109, GY + .124, z - .215 if x == 0 else z - .17, z + .215 if x == 0 else z + .17, m, b=.003)
        fins_x(x - w / 2 + .014, x + w / 2 - .014, GY + .123, GY + .215, z - .165, z + .165, 10 if x == 0 else 7, .010, m)
        if x == 0:
            for sx in (-1, 1):
                screw(sx * .255, GY + .124, z, .022, .014)
    hx, hz = L['hgxPcie']
    at('base', 'PCIe switch 3')
    box(hx - .15, hx + .15, GY - .001, GY + .030, hz - .15, hz + .15, CHIP, b=.003)
    box(hx - .17, hx + .17, GY + .029, GY + .052, hz - .17, hz + .17, FIN, b=.004)
    combs('pcie', hx, hz)
    nvswitches()
    for i, (x, z) in enumerate(GPUS):
        gpu_module(i, x, z)
        gpu_sink(i, x, z)
    guides()
    side_duct(-1, 'base')


def gpu_module(i, x, z):
    """the SXM5 module: near-black board, regulator columns, small parts; its package is a group of its own"""
    at('base', f'GPU module {i + 1}')
    f = GY - .03
    w, d = L['sxm']['w'], L['sxm']['d']
    box(x - w / 2, x + w / 2, f + .035, f + .065, z - d / 2, z + d / 2, 'GPU module board', r=.015, b=.003)
    for dz in (-.45, .45):
        box(x - .24, x + .24, GY - .002, f + .036, z + dz - .07, z + dz + .07, CBLK, b=0)
    for s in (-1, 1):
        for k in range(9):
            cbox(x + s * L['vrmDX'], f + .090, z - .56 + k * .14, .070, .052, .070, IND, b=.007)      # their tops end in the package's plane
    n = pick(12, 24)
    for k in range(n):
        for s in (-1, 1):
            bare(x - .28 + k * .56 / (n - 1), f + .0715, z + s * .335, pick(.022, .013), .014, .013, TAN)
            bare(x - .28 + k * .56 / (n - 1), f + .0715, z + s * .372, pick(.022, .013), .014, .013, TAN)
    for s in (-1, 1):
        box(x - .10, x + .10, f + .064, f + .105, z + s * .52 - .05, z + s * .52 + .05, CHIP, b=.003)
        for dx in (-.19, .19):
            bare(x + dx, f + .077, z + s * .52, .10, .026, .06, CHIP)
        for sx in (-1, 1):
            bare(x + sx * .255, f + .074, z + s * .655, .05, .020, .035, TAN)


def packages():
    P = L['package']
    f = GY - .03
    base, top = f + .089, f + .12 - .004                                                              # the substrate's top; the plane the silicon ends in, one interface layer under the sink
    under = .0004                                                                                # the mold's ground top, just under the silicon (package-closed.js draws it further back)
    for i, (x, z) in enumerate(GPUS):
        at('packages', f'H100 GPU {i + 1}')
        tile = lambda o, y0, y1, mat, b: plate(rect(x + o['x'] - o['w'] / 2, x + o['x'] + o['w'] / 2, z + o['z'] - o['d'] / 2, z + o['z'] + o['d'] / 2), [], y0, y1, mat, 'y', b, n=1)
        tile(P['substrate'], f + .0645, base, 'GPU package substrate solder mask', .002)
        tile(P['interposer'], base - .001, base + .006, 'CoWoS-S silicon interposer', .001)
        dies = P['dies'] + P['hbm']
        fx = max(abs(o['x']) + o['w'] / 2 for o in dies) + .002; fz = max(abs(o['z']) + o['d'] / 2 for o in dies) + .002
        box(x - fx, x + fx, base + .004, top - under, z - fz, z + fz, 'Package mold, between the dies', b=0)
        iw, idd = P['interposer']['w'] / 2 - .0008, P['interposer']['d'] / 2 - .0008
        plate(rect(x - iw, x + iw, z - idd, z + idd, .003, 2), [rect(x - fx, x + fx, z - fz, z + fz)], base + .001, top - under, 'Package mold, ground flat', 'y', .001, n=1)
        for o in P['dies']:
            tile(o, base + .005, top, 'GPU die silicon backside', .0008)
        for o in P['hbm']:
            tile(o, base + .005, top, 'Blank silicon spacer' if o['spare'] else 'HBM molded top', .0008)
        R = P['ring']
        plate(rect(x - R['w'] / 2, x + R['w'] / 2, z - R['d'] / 2, z + R['d'] / 2, .020), [rect(x - R['w'] / 2 + R['band'], x + R['w'] / 2 - R['band'], z - R['d'] / 2 + R['bandD'], z + R['d'] / 2 - R['bandD'], .016)], base - .001, top - P['ringDrop'], 'Package ring, matt metal', 'y', .002, n=1)
        for c in P['caps']:
            for k in range(0, c['n'], 2):
                u = (k - (c['n'] - 1) / 2) * .13
                bare(x + (c['x'] + u) * .1, base + .004, z + c['z'] * .1, .009, .009, .016, 'Package ceramic parts')


def gpu_sink(i, x, z):
    """one GPU's heat sink, base to cover: copper base, a close stack of level fins, a clear strip along both long sides of the
    top and the plain champagne cover between them on four corner screws"""
    at('cooling' if i == L['lifted'] else 'base', f'GPU {i + 1} heat sink')
    S = L['sink']
    w, d, top = S['w'], S['d'], S['top']
    y0 = GY - .03 + .12
    box(x - w / 2 + .01, x + w / 2 - .01, y0, y0 + S['base'], z - d / 2 + .04, z + d / 2 - .04, CUB, r=.02, b=.006)
    stack = [q for q in STACKS if q['kind'] == 'gpu'][i]
    fy1 = stack['y1']
    tower(stack)
    for sx in (-1, 1):                                                                             # its captive screws reach down to the module's board
        for sz in (-1, 1):
            lathe([(.013, y0 - .057), (.017, y0 - .045), (.017, y0 + .01)], SCS, (x + sx * .335, 0, z + sz * .660), 'y', pick(8, 18))
    for s in (-1, 1):                                                                              # the frame that carries the cover, over the stack's top edge front and rear
        box(x - w / 2 + .014, x + w / 2 - .014, top - .20, top - .028, *sorted((z + s * (d / 2 - .032), z + s * (d / 2 - .016))), MOLD, b=.002)
    cw = .247                                                                                      # half the cover's width
    plate(rect(x - cw, x + cw, z - d / 2, z + d / 2, .010), [], top - .020, top, CHAMP, 'y', .005)
    box(x - cw + .012, x + cw - .012, fy1 - .004, top - .019, z - d / 2 + .034, z + d / 2 - .034, MOLD, b=0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            screw(x + sx * .178, top, z + sz * .672, .027, .010)
    for s in (-1, 1):
        a, b = x + s * (cw - .010), x + s * (w / 2 - .003)
        # the strip: a clear channel folded down over the stack's side, a pale insert under it, a darker tab at each end
        plate([(a, top - .014), (b, top - .014), (b, top - .14), (b - s * .010, top - .14), (b - s * .010, top - .026), (a, top - .026)], [], z - d / 2 + .012, z + d / 2 - .012, CLR, 'z', .0015, n=1)
        box(*sorted((x + s * .238, x + s * .372)), fy1 - .004, top - .058, z - .722, z + .722, MOLD, b=0)
        for q in (-1, 1):
            box(*sorted((x + s * .285, x + s * .362)), top - .030, top - .010, *sorted((z + q * .003, z + q * .30)), INS, b=.002)
            box(*sorted((x + s * .262, x + s * .388)), top - .030, top - .011, *sorted((z + q * .50, z + q * (d / 2 - .034))), 'Tray clear tab', r=.01, b=.002)


def nvswitches():
    z = L['swZ']
    for i, x in enumerate(L['swX']):
        at('base', f'NVSwitch {i + 1}')
        box(x - .21, x + .21, GY - .001, GY + .032, z - .21, z + .21, CHIP, r=.01, b=.003)
        caps(x, z, .42, .42, GY, 7)
        at('base', f'NVSwitch {i + 1} heat sink')
        box(x - .375, x + .375, GY + .031, GY + .090, z - .44, z + .44, CUB, r=.015, b=.005)
        tower([q for q in STACKS if q['kind'] == 'switch'][i], 'Tray fin gray')
        for sx in (-1, 1):
            for sz in (-1, 1):
                screw(x + sx * .335, GY + .089, z + sz * .40, .020, .016)
    # the see-through gray shroud: four boxes side by side, open in front and behind, the inner two cut short behind a black block
    y1, t = 2.90, .012
    for i, x in enumerate(L['swX']):
        at('base', f'air shroud {i + 1}')
        inner, s = abs(x) < .8, 1 if x > 0 else -1
        z0, z1 = z - .50, (z + .15 if inner else z + .485)
        a, b = x - .413, x + .413
        box(a, b, y1 - t, y1, z0, z1, CLR, r=.012, b=.003)
        for e in (a + t / 2, b - t / 2):                                                           # the walls stand on the baseboard
            box(e - t / 2, e + t / 2, GY - .001, y1 - t + .001, z0 + .004, z1 - .004, CLR, b=0)
        plate([(a + .05, z0 + .05), (a + .13, z0 + .05), (a + .05, z0 + .13)], [], y1 - .001, y1 + .003, INS, 'y', 0)     # a small pressed mark in the lid's corner
        if not inner:
            box(*sorted((x + s * .345, x + s * .402)), y1 - .14, y1 - t + .001, z0 + .02, z1 - .02, MOLD, b=.01)       # the darker band by the outer wall


def guides():
    at('base', 'air guides')
    top, zs = SINK_TOP - .03, L['swZ']
    plate(round_poly([(-.84, zs + .145), (.84, zs + .145), (.84, -1.905), (-.84, -1.905)], .01, 2), [], 2.60, 2.93, MOLD, 'y', .008)     # behind the shroud's inner two boxes: the black block
    for x in (-.84, 0, .84):                                                                         # its skirts down the gaps between the stacks, dark in the rear figure
        box(x - .048, x + .048, GY + .16, 2.62, zs + .160, zs + .172, MOLD, b=0)
    for s in (-1, 1):
        box(s * .74, s * 1.02, 2.72, 2.885, zs + .30, -1.905, MOLD, b=.008)
        screw(s * .92, 2.885, -1.96, .034, .040)
        lathe([(.022, GY - .005), (.022, 2.61)], SCS, (s * .84, 0, -1.945), 'y', pick(10, 20))
    # the bar between the two rows of sinks, with its row of screws, on two posts between the columns
    zc = sum(L['gpuZ']) / 2
    box(-1.66, 1.66, top - .30, top - .02, zc - .040, zc + .040, MOLD, b=.006)
    for x in (-1.55, -.84, -.02, .84, 1.55):
        screw(x, top - .02, zc, .030, .016, SCS if abs(x) < 1 else SCB)
    for s in (-1, 1):
        lathe([(.022, GY - .001), (.022, top - .29)], SCS, (s * .84, 0, zc), 'y', pick(10, 20))
    at('base', pick('air guides', 'front lid'))
    # in front of the front row: a black lid from the sinks to the beam, open over the middle converters' heat sinks
    z0, z1 = L['gpuZ'][0] + L['sink']['d'] / 2 + .012, ZT - .56
    plate([(-1.70, z0), (1.70, z0), (1.70, z0 + .06), (2.02, z0 + .36), (2.02, z1), (.36, z1), (.36, z1 - .27), (-.36, z1 - .27), (-.36, z1), (-2.02, z1), (-2.02, z0 + .36), (-1.70, z0 + .06)], [], top - .060, top - .030, MOLD, 'y', .008)
    for s in (-1, 1):
        box(s * .85 - .28, s * .85 + .28, top - .031, top - .012, z0 + .03, z1 - .02, MOLD, r=.02, b=.006)
        screw(s * .90, top - .012, z0 + .08, .024, .012)
        box(*sorted((s * .350, s * .366)), top - .42, top - .04, z1 - .28, z1 + .02, MOLD, b=.003)
        lathe([(.020, GY - .001), (.020, top - .055)], SCS, (s * 1.66, 0, z1 - .08), 'y', pick(10, 20))
    at('base', pick('air guides', 'steel lid beam'))
    # the steel beam over the connectors, folded, with its long swage
    a, b, y = ZT - .575, ZT - .10, 3.44
    plate(rect(-2.12, 2.12, a, b, .02), [], y - .016, y, ST, 'y', .005)
    for z in (a + .010, b - .010):
        box(-2.12, 2.12, y - .20, y - .006, z - .010, z + .010, ST, b=.004)
    emboss(-1.99, 1.99, (a + b) / 2 - .085, (a + b) / 2 + .085, y - .001, r=.07)
    box(2.085, 2.12, DECK + .02, y - .01, b - .16, b - .02, ST, b=.004)                                # its near leg
    # the pale panel high behind the rear sheet, and the steel beside it
    at('base', 'rear air panel')
    box(-1.51, 1.59, 2.945, 3.386, ZR + .16, ZR + .18, 'Tray air panel', b=.004)
    for a, b in ((-2.09, -1.53), (1.61, 2.09)):
        box(a, b, 2.96, 3.386, ZR + .28, ZR + .295, PSU, b=.003)
    box(-2.114, 2.10, 3.385, 3.40, ZR + .12, ZR + .60, ST, b=.003)
    # a black dam between the shroud and the far wall, under the side duct: the air goes through the sinks, and the sheet looks into the dark there
    # as in the figure (representative)
    air_dam(-1, 'base')
    for x in (-1.528, 1.600):
        box(x - .010, x + .010, 2.945, 3.386, ZR + .15, ZR + .60, ST, b=.002)


def air_dam(s, group):
    plate(rect(s * 1.677, s * 2.0965, GY - .001, 2.93), [], -2.630, -2.612, MOLD, 'z', 0)
    plate(rect(-2.620, ZR + .05, DECK + .02, 2.93), [], *sorted((s * 2.1125, s * 2.098)), 'Tray duct gray', 'x', 0)          # and a dark lining on the wall behind it


def side_duct(s, group):
    """the folded steel air guide along a side wall: a sloped sheet from the wall in to the sinks, its ends cut at 45 degrees"""
    at(group, f'side duct {"left" if s < 0 else "right"}')
    y = lambda x: 3.300 - (2.105 - abs(x)) / .40 * .150                                                  # high at the wall, lower at the sinks
    z0, z1, xo, xi = -3.08, 1.90, 2.114, 1.705
    P = [(xo, z0), (xi, z0 + .37), (xi, z1 - .37), (xo, z1)]
    n = len(P)
    V = np.array([(s * x, y(x) - h, z) for h in (0, .016) for x, z in P])
    solid(V, [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6)] + [q for k in range(n) for q in ((k, k + n, (k + 1) % n + n), (k, (k + 1) % n + n, (k + 1) % n))], ST)
    box(*sorted((s * xi, s * (xi + .014))), y(xi) - .30, y(xi) - .002, z0 + .38, z1 - .38, ST, b=.003)        # folded down along the sinks
    m = pick(12, 24)
    for z in (-1.86, .16):                                                                          # round holes and keyholes, in pairs along it
        for key, dz in ((False, 0), (True, .55)):
            x, q = 1.93, z + dz
            pts = disc(x, q, .050, m)
            if key:
                a, w = math.radians(-65), math.radians(310)
                pts = [(x + .05 * cos(a + w * k / m), q + .05 * sin(a + w * k / m)) for k in range(m + 1)] + [(x - .021, q - .13), (x + .021, q - .13)]
            V = np.array([(s * px, y(px) + h, pz) for h in (.0012, -.004) for px, pz in pts])
            c, k_ = len(V), len(pts)
            V = np.vstack([V, [s * x, y(x) + .0012, q], [s * x, y(x) - .004, q]])
            solid(V, [f for k in range(k_) for f in ((k, (k + 1) % k_, c), ((k + 1) % k_ + k_, k + k_, c + 1), (k, k + k_, (k + 1) % k_ + k_), (k, (k + 1) % k_ + k_, (k + 1) % k_))], GASK if key else PSU)
    for z in (z0 + .30, z1 - .30):
        lathe([(.013, -.004), (.013, .0025)], GASK, (s * 1.99, y(1.99), z), 'y', 8)


# ----------------------------------------------------------------------------------------------------------------- rear
def loop_handle(x, y, z, w=.46, out=.125):
    """a flat steel strip bent into a handle, lying level"""
    plate(rect(x - w / 2, x + w / 2, z - out, z + .05, .07), [rect(x - w / 2 + .052, x + w / 2 - .052, z - out + .050, z + .02, .035)], y - .010, y + .010, ST, 'y', .006)


def thumb(x, y, z):
    lathe([(.050, .006), (.050, -.012), (.046, -.018), (.034, -.018)], GRN, (x, y, z), 'z', pick(24, 40), True)
    lathe([(.033, .004), (.033, -.026), (.028, -.032)], SCS, (x, y, z), 'z', pick(20, 32), True)
    cross(x, y, z - .032, .013)


def cross(x, y, z, r):
    """a cross recess in a screw's head, facing the rear"""
    bare(x, y, z, 2 * r, r * .5, .0012, GASK)
    bare(x, y, z - .0002, r * .5, 2 * r, .0012, GASK)


def captive(x, y, z):
    lathe([(.052, .004), (.052, -.020), (.047, -.025)], SCB, (x, y, z), 'z', pick(24, 32), True)
    lathe([(.031, .002), (.031, -.027), (.027, -.030)], SCS, (x, y, z), 'z', pick(20, 28), True)
    cross(x, y, z - .030, .012)


def back(x0, x1, y0, y1, d0=0., d1=.03, mat=ST, b=.004, r=.0):
    """a flat piece on the rear face: from d0 behind it to d1 in front"""
    plate(rect(x0, x1, y0, y1, r), [], ZR - d0, ZR + d1, mat, 'z', b)


def rear():
    z = ZR
    at('rear', 'chassis rear frame')
    back(-2.196, 2.196, H - .050, H - .004, .0, .06)                                                 # just inside the side walls' faces
    for s in (-1, 1):
        back(s * 2.128, s * 2.196, .02, H - .045, .001, .06)
        back(s * 2.150, s * 2.178, 1.50, 3.0, .008, .0, b=.002)
        lathe([(.026, .004), (.026, -.010), (.020, -.013)], SCS, (s * 2.165, .15, z), 'z', pick(10, 20))
    for a, b in ((1.384, 1.446), (.438, .498)):                                                       # dark gaps between the trays, a folded lip in each
        back(-2.128, 2.128, a, b, -.034, .055, MOLD, 0)
        back(-2.05, 2.05, a + .022, a + .036, -.012, .050, b=.002)
    at('rear', 'GPU tray rear')
    y0, y1 = 1.445, 3.505
    # one sheet: a plain border, a field of hexagons, and the plain tongue the two thumb screws stand on
    plate(rect(-2.122, 2.122, y0, y1, .012), [round_poly([(-2.055, y0 + .075), (-.215, y0 + .075), (-.215, y0 + .335), (.215, y0 + .335), (.215, y0 + .075), (2.055, y0 + .075), (2.055, y1 - .035), (-2.055, y1 - .035)], .012, 2)], z, z + .024, ST, 'z', .003)
    sheet('hex', -2.062, 2.062, y0 + .066, y1 - .026, z + .003, -1, .012, keep=[(-.215, .215, y0, y0 + .335)])
    tx, ty = L['rear']['gpuThumb']
    for s in (-1, 1):
        back(s * .055, s * .205, ty - .075, ty + .075, .006, .001, r=.02, b=.003)
        thumb(s * tx, ty, z - .006)
        back(s * .022, s * .036, y0 + .001, ty + .07, .020, .001, b=.003)
        loop_handle(s * .25, y0 + .012, z)
        back(s * .245, s * .285, y0 + .004, y0 + .050, .030, .001, GRN)
    motherboard_rear(z)


def motherboard_rear(z):
    R = L['rear']
    cy = L['cageY']
    at('rear', 'motherboard tray rear')
    lo, hi = .497, 1.385
    # the panel: right (+x) card brackets, a captive-screw strip, the cage bay, the left brackets, a second strip; the I/O row under them
    slots = {'right': (.875, 2.05), 'left': (-1.80, -.565)}
    rows = {'top': (1.120, 1.284), 'mid': (.908, 1.072), 'low': (.712, .868)}
    cut = [rect(a + .012, b - .012, y0 + .004, y1 - .004, .004) for a, b in slots.values() for y0, y1 in rows.values()]
    vents = [rect(.028, .500, 1.092, 1.304, .01), rect(-.500, -.028, 1.092, 1.304, .01)]
    ports = [rect(x - OS['cageW'] / 2 + .002, x + OS['cageW'] / 2 - .002, cy - .074, cy + .074, .004) for x in L['cageX']]
    ports = [rect(L['cageX'][0] - .122, L['cageX'][1] + .122, cy - .073, cy + .073, .004), rect(L['cageX'][2] - .1215, L['cageX'][3] + .122, cy - .073, cy + .073, .004)]
    jack = [rect(x - .078, x + .078, y - .064, y + .064, .004) for x, y in R['rj45']]
    small = [rect(x - .062, x + .062, y - .022, y + .022, .004) for x, y in R['usb']] + [rect(R[k][0] - .078, R[k][0] + .078, R[k][1] - .035, R[k][1] + .035, .014) for k in ('vga', 'com')]
    patches = [(1.76, 2.09, .555, .700), (1.225, 1.365, .555, .700), (-.79, -.615, .535, .705), (-1.14, -.86, .555, .700), (-2.09, -1.45, .555, .700)]
    plate(rect(-2.122, 2.122, lo, hi, .01), cut + ports + vents + jack + small + [rect(*p) for p in patches], z, z + .022, ST, 'z', .003)
    for a, b, c, d in patches:
        sheet('vent', a - .006, b + .006, c - .006, d + .006, z + .004, -1)
    for x0, x1 in ((.022, .506), (-.506, -.022)):
        sheet('vent', x0, x1, 1.086, 1.310, z + .004, -1)
    # card brackets: a bright strip with upright slots round the ports; the empty ones carry small vents
    storage = L['storageX']
    for a, b, c, d in ((.872, 2.112, .702, .708), (-2.112, -.560, .702, .708), (.644, .650, .905, 1.378), (-.5605, -.5545, .708, 1.378), (.866, .872, .708, 1.378), (-1.812, -1.806, .708, 1.378), (.030, .044 - .008, .530, .70), (-.036, -.030, .530, .70)):
        back(a, b, c, d, .0026, .004, GASK, 0)                                                       # the seams between the tray's own panels
    occupied = {('right', 'top'): storage[2:], ('right', 'mid'): storage[2:], ('left', 'mid'): storage[:2]}
    for side, (a, b) in slots.items():
        for name, (y0, y1) in rows.items():
            at('rear', f'bracket {side} {name}')
            q = occupied.get((side, name), [])
            yq = {'top': L['cardY'][1], 'mid': L['cardY'][0]}.get(name, 0) + L['storageDY']
            tab = b - .078                                                                       # the bent tab at the bracket's +x end
            # nearly the whole bracket is open, as in the port view: four rows of hexagons, or two of slots either side of the ports
            fields = [rect(a + .014, tab - .016, y0 + .008, y1 - .008)] if not q else [rect(a + .014, min(q) - .112, y0 + .014, y1 - .014), rect(max(q) + .112, tab - .016, y0 + .014, y1 - .014)]
            fields = [f for f in fields if f[1][0] - f[0][0] > .05]
            plate(rect(a + .006, b - .006, y0, y1, .006), [rect(x - .0975, x + .0975, yq - .0485, yq + .0485, .004) for x in q] + fields, z - .004, z + .012, ST, 'z', .003, n=1)
            for f in fields:
                xs, ys = [p[0] for p in f], [p[1] for p in f]
                sheet('slot' if q else 'vent', min(xs) - .004, max(xs) + .004, min(ys) - .004, max(ys) + .004, z + .001, -1, .008)
            back(tab - .008, b - .010, y0 + .022, y1 - .022, .026, .002, r=.01)
            back(tab + .012, b - .030, y0 + .042, y1 - .042, .0275, -.020, GASK, 0)
            if q:
                for x in q:                                                                      # the row of short slots under each port
                    for k in range(4):
                        bare(x - .0675 + k * .045, y0 + .0155, z - .0042, .026, .012, .0012, GASK)
            for x in q:                                                                          # a black socket in a thin steel lip: dark walls, a dark back, the contacts' tongue
                plate(rect(x - .0877, x + .0877, yq - .0397, yq + .0397), [rect(x - .0815, x + .0815, yq - .0345, yq + .0345)], z - .004, z + .235, GASK, 'z', 0)
                bare(x, yq, z + .230, .170, .076, .008, GASK)
                bare(x, yq - .006, z + .155, .140, .011, .145, 'Tray supply black')
                bare(x, yq + .0004, z + .098, .118, .0016, .022, GOLD)
                plate(rect(x - .1005, x + .1005, yq - .0525, yq + .0525, .004), [rect(x - .088, x + .088, yq - .040, yq + .040, .004)], z - .014, z + .016, CAGE, 'z', .003, n=1)
        at('rear', f'bracket {side} holes')
        for y in (1.096, .890):                                                                    # a row of round holes between the cards
            row(a + .035, b - .10, 20, lambda x, y=y: hole(x, y, z, .0155, GASK, 'z', -.0022))
        if side == 'right':                                                                        # and three by each card's tab
            for y0, y1 in rows.values():
                row(y0 + .035, y1 - .035, 3, lambda y: hole(b + .028, y, z, .011, GASK, 'z', -.0022))
    at('rear', 'captive screw strips')
    for a, b in ((.655, .858), (-2.020, -1.815)):
        back(a, b, .708, 1.375, .016, .001, r=.012)
        for y in (1.265, 1.008):
            captive((a + b) / 2, y, z - .016)
        for y in (1.168, 1.10, .86, .79):
            hole((a + b) / 2, y, z - .016, .013, GASK, 'z', -.0022)
    for s in (-1, 1):
        lathe([(.024, .004), (.024, -.007), (.018, -.010)], SCS, (s * 2.075, 1.30, z), 'z', pick(12, 24))
    at('rear', 'cage bay face')
    for s in (-1, 1):
        for y in (.99, 1.27):
            screw(s * .588, y, z, .020, .008, SCB, 'z', -1)
        row(1.03, 1.30, pick(5, 7), lambda y, s=s: hole(s * .535, y, z, .012, GASK, 'z', -.0022))
    for x in L['cageX']:
        w, h = OS['cageW'], OS['cageH']
        plate(rect(x - w / 2 - .001, x + w / 2 + .001, cy - h / 2 - .005, cy + h / 2 + .005, .004), [rect(x - OS['innerW'] / 2, x + OS['innerW'] / 2, cy - OS['innerH'] / 2, cy + OS['innerH'] / 2, .003)], z - .022, z + .042, CAGE, 'z', .003, n=1)
    row(-.51, .51, 22, lambda x: hole(x, .872, z, .0145, GASK, 'z', -.0022))
    row(-.545, .545, 24, lambda x: hole(x, .806, z, .0145, GASK, 'z', -.0022) if abs(x) > .215 else None)
    at('rear', 'small rear ports')
    for x, y in R['rj45']:
        plate(rect(x - .081, x + .081, y - .067, y + .067, .004), [round_poly([(x - .060, y - .048), (x + .060, y - .048), (x + .060, y + .030), (x + .028, y + .030), (x + .028, y + .050), (x - .028, y + .050), (x - .028, y + .030), (x - .060, y + .030)], .002, 1)], z - .006, z + .10, CAGE, 'z', .003, n=1)
        box(x - .066, x + .066, y - .055, y + .056, z + .040, z + .098, CBLK, b=0)
        for k in range(8):
            bare(x - .035 + k * .010, y - .042, z + .030, .004, .014, .035, GOLD)
    for x, y in R['usb']:
        plate(rect(x - .065, x + .065, y - .025, y + .025, .004), [rect(x - .055, x + .055, y - .016, y + .016, .003)], z - .006, z + .08, CAGE, 'z', .003, n=1)
        bare(x, y + .006, z + .036, .086, .009, .072, CWHT)
        bare(x, y, z + .072, .112, .034, .006, GASK)
    for (x, y), mat in ((R['vga'], 'Tray vga blue'), (R['com'], CHIP)):
        for s in (-1, 1):
            lathe([(.024, .003), (.024, -.012), (.018, -.016)], SCS, (x + s * .115, y, z), 'z', 6)
        plate(rect(x - .082, x + .082, y - .039, y + .039, .014), [rect(x - .070, x + .070, y - .029, y + .029, .012)], z - .014, z + .03, SCS, 'z', .003, n=1)
        plate(rect(x - .072, x + .072, y - .031, y + .031, .012), [], z - .002, z + .025, mat, 'z', .002)
        for dy in (.013, 0, -.013):
            for k in range(5):
                bare(x - .044 + k * .022 + (.005 if dy == 0 else 0), y + dy, z - .003, .006, .006, .004, GASK)
    x, y, w, h = R['display']
    plate(rect(x - w / 2, x + w / 2, y - h / 2, y + h / 2, .008), [], z - .012, z + .001, 'Tray display dark', 'z', .004)
    for (x, y), mat in ((R['uid'], PSU), (R['power'], 'Tray link light'), (R['reset'], 'Tray port light red')):
        lathe([(.022, .003), (.022, -.004), (.018, -.006)], SCS, (x, y, z), 'z', pick(16, 24), True)
        lathe([(.017, .001), (.017, -.008), (.013, -.010)], mat, (x, y, z), 'z', pick(16, 24), True)
    tx, ty = R['thumb']
    for s in (-1, 1):
        back(s * .042, s * .200, ty - .065, ty + .065, .006, .001, r=.02, b=.003)
        thumb(s * tx, ty, z - .006)
        back(s * .016, s * .030, lo + .02, ty + .06, .020, .001, b=.003)
        loop_handle(s * .25, lo + .014, z)
        back(s * .245, s * .285, lo + .006, lo + .048, .030, .001, GRN)


def modules():
    """the four seated twin-port OSFP modules: nose, two receptacles, black pull tab (the figures show the cages empty)"""
    cy, face = L['cageY'], L['cageFaceZ']
    for i, x in enumerate(L['cageX']):
        at('modules', f'optical module {i + 1}')
        plate(rect(x - .1115, x + .1115, cy - .0640, cy + .0640, .006), [], face + .09, ZR + .34, 'Tray module shell', 'z', .004)
        win = [rect(x + s * .052 - .040, x + s * .052 + .040, cy - .030, cy + .026, .004) for s in (-1, 1)]
        plate(rect(x - .1129, x + .1129, cy - .0650, cy + .0650, .008), win, face, face + .095, 'Tray module shell', 'z', .005)
        for s in (-1, 1):
            u = x + s * .052
            plate(rect(u - .041, u + .041, cy - .031, cy + .027), [rect(u - .030, u + .030, cy - .016, cy + .012)], face + .012, face + .092, CBLK, 'z', .002)
            bare(u, cy - .002, face + .060, .044, .020, .072, 'Tray ferrule')
            bare(x + s * .098, cy - .064, face - .055, .010, .018, .13, 'Tray pull tab')
        plate(rect(x - .103, x + .103, face - .20, face - .11, .025), [rect(x - .062, x + .062, face - .178, face - .135, .018)], cy - .073, cy - .055, 'Tray pull tab', 'y', .005)


if RACK:
    for i, px in enumerate(L['psuX']):
        at('rear', f'power supply {i + 1} rear')
        supply_rear(px)
    rear(); modules()
    at('rear', 'dark inside')                                                                      # what the pierced sheets look into: a dark server, 45 mm deep
    bare(0, H / 2, ZR + .455, 4.36, H - .06, .010, MOLD)
    for s in (-1, 1):
        bare(s * 2.185, H / 2, ZR + .26, .010, H - .08, .39, MOLD)
        bare(0, H / 2 + s * (H / 2 - .04), ZR + .26, 4.36, .010, .39, MOLD)
    K.write('dgx-h100', 'h100', OUT, {'basis': 'The rear of a closed DGX H100, for the rack.'}, detail='rack')
    print('DGX_H100 rack', sum(p['triangles'] for p in K.PARTS.values()), 'triangles'); print('DGX_H100_DONE'); raise SystemExit(1 if K.FAIL else 0)
for part in (chassis, front, fan_bodies, midplane, supplies, motherboard_tray, gpu_tray, packages, rear, modules) + ((near_side,) if HD else ()):
    part()
K.finish('dgx-h100', 'DGX_H100', 'h100', OUT, {'basis': 'Layout after NVIDIA\'s public DGX H100 user guide figures; hidden parts representative.'}, (('seated', set(GROUPS)),) + (() if HD else (('lifted', {'cooling'}),)), gap=.0045)     # a heat sink stands an interface layer, 0.4 mm, over its package
