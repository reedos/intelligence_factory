"""The three copper cable plugs of level 9, whole and at true length: one model for the website and the Unreal build
(12/26/2026, close-up findings L9.2 to L9.4; it takes the place of build-links.py's copper part, copper-parts-kit.py's added
pieces and the native reference between them).

What: one end each of a DAC, an ACC and an AEC, drawn from the sizes and shapes of NVIDIA's MCP4Y10 drawings
(networking-docs.nvidia.com, mcp4y10nxxx2x400pub: finned and flat-top plug, plug in its cage, open end) and the OSFP MSA:
a 100.0 x 22.58 mm metal body, 13.0 mm tall finned and 9.5 mm flat, its bottom 1.5 mm deeper under the last 15 mm; a sheet
steel latch, one piece from a slider with tongue and window on each side up over the back of the body; a molded housing to
120 mm; a black pull, joined to the latch, on to 138.4 mm; a boot to 155 mm; and the cable, on past it in one easy bend.
No picture, logo, wordmark or label of NVIDIA's is copied: shapes and sizes only. One cable a plug is this site's settled
drawing (NVIDIA's twin-port plugs have two), so the housing's inside, the boot and all that is inside the body are
representative, as are the chips and the card's routing. Shapes that a drawing gives in millimetres from the plug's tip are
written so here: D(mm).

  web   one GLB for the page: copper-hardware.glb, a mesh a material and layer, named copper-hardware_<layer>_<material>
  hd    one GLB per layer for Unreal: more steps round, the braid's weave, the tape's lap, six-lobe screws; a mesh a material

Layers (what moves, and how far: layout.json "close"): base stays; card (with acc_chip and aec_chip) and cable come down
together; cover (the metal upper half and the housing's) and pull (latch and pull) come down together.

Frame: scene cm while building (x across the plugs, y up, z along them with the host at +z), in the taken apart pose; the
GLBs are in metres, +Y up. Numbers of the card, the lanes, the pairs and the cable are read from kits/copper/layout.json
(node tools/copper-layout.mjs, from src/scenes/side-geometry.js).

Usage: blender -b --factory-startup --python-exit-code 1 -P tools/blender/copper-cable-kit.py -- web|hd [out_dir]
out_dir defaults to tools/blender/kits/copper. Writes the GLBs and kit-<detail>.json, and ends with exit code 1 if a solid is
open, two materials share a face, a part touches nothing, or the shut plug's pairs run into its shell. Then, for the site:
tools/compress-models.mjs on a copy at public/models/copper-hardware.glb. Prints COPPER_CABLE_DONE."""
import json, math, pathlib, sys
import bpy
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import kit_solids as K
from kit_solids import at, plate, rect, round_poly, solid, disc, lathe

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DETAIL = ARGS[0] if ARGS else 'web'
if DETAIL not in ('web', 'hd'):
    print('COPPER_CABLE_FAIL first argument: web or hd'); raise SystemExit(1)
HD = DETAIL == 'hd'
HERE = pathlib.Path(__file__).resolve().parent
OUT = pathlib.Path(ARGS[1] if len(ARGS) > 1 else HERE / 'kits/copper').resolve(); OUT.mkdir(parents=True, exist_ok=True)
L = json.loads((HERE / 'kits/copper/layout.json').read_text(encoding='utf-8'))
pick = lambda web, hd: hd if HD else web
pi, sin, cos, hypot = math.pi, math.sin, math.cos, math.hypot
FAIL = K.FAIL

# ---------------------------------------------------------------------------------------------------- the materials
ZINC, NICKEL, STEEL, DARK, RUBBER = 'Satin die-cast zinc', 'Satin nickel lifted cover', 'Latch spring steel', 'Recessed mechanical seams', 'Plug gasket rubber'
HOUSE, PULL, ETCH = 'Molded black backshell', 'Molded black pull tab (OSFP copper)', 'Laser etched line'
MASK, UNDER, EDGE, TRACE, GOLD, LAND = 'Physical 0.006', 'Card mask underside', 'Card laminate edge', 'Card plated copper trace', 'Gold contact pads', 'Plug ground land'
TAPE, INSUL, COPPER, DRAIN, SOLDER, BAR = 'Plug twinax tape', 'Plug twinax insulation', 'Plug twinax copper', 'Plug drain wire', 'Plug solder', 'Plug ground bar'
JACKET, PURPLE, BRAID, WRAP, FILLER, FERRULE, BOOT = 'Plug cable jacket', 'Plug cable jacket purple', 'Plug cable braid', 'Plug cable wrap', 'Plug cable filler', 'Plug crimp ferrule', 'Plug strain boot'
MOLD, LEAD, MARK, SUB, LID, IND, TAN, RES = 'Molded active package', 'Tinned package leads', 'Laser etched package mark', 'Dark BGA substrate', 'Nickel plated package lid', 'Molded power inductor', 'Package ceramic', 'Chip resistor body'
LOOKS = {   # base colour (linear), metallic, roughness, finish word, what it is
    ZINC: ((.50, .53, .56), .9, .36, 'none', 'plated die-cast lower case: one finish with the upper half'),
    NICKEL: ((.50, .53, .56), .9, .36, 'none', 'plated upper half with its fins'),
    STEEL: ((.36, .36, .35), 1., .38, 'Brushed', 'the latch: sheet steel, darker than the plated case, as NVIDIA draws it'),
    DARK: ((.018, .019, .021), .3, .5, 'none', 'holes and gaps, in shade'),
    RUBBER: ((.014, .015, .016), 0., .7, 'none', 'the gasket band ahead of the latch'),
    HOUSE: ((.030, .0292, .0282), 0., .50, 'Grain', 'the molded housing behind the body'),
    PULL: ((.0115, .011, .0105), 0., .46, 'Grain', 'the molded pull: black for copper cables (OSFP MSA Table 3-3)'),
    ETCH: ((.16, .165, .17), .4, .6, 'none', 'a laser line on the flat top'),
    MASK: ((.02, .10, .065), .05, .4, 'none', "the card's top face: wears the painted picture (textures/pcb/copper-*), UVs given"),
    UNDER: ((.02, .10, .065), .05, .42, 'none', "the card's underside, plain mask"),
    EDGE: ((.030, .046, .026), 0., .85, 'none', 'cut glass fibre: dull dark green, as the drawings show the card edge'),
    TRACE: ((.50, .335, .155), .7, .5, 'none', 'plated traces, set in the mask: dull, less pink than bare copper'),
    GOLD: ((1., .70, .24), .62, .3, 'none', 'hard gold contacts: bright and clean against the dark laminate'),
    LAND: ((.85, .66, .36), .7, .3, 'none', 'gold plated lands and via rings'),
    TAPE: ((.62, .65, .69), .85, .34, 'Brushed', 'aluminium-polyester shield tape round each pair'),
    INSUL: ((.80, .78, .72), 0., .5, 'none', 'foamed insulation'),
    COPPER: ((.95, .58, .40), 1., .35, 'Machined', 'bare conductor'),
    DRAIN: ((.72, .72, .70), 1., .4, 'Machined', 'tinned drain wire'),
    SOLDER: ((.80, .81, .82), 1., .26, 'none', 'reflowed solder'),
    BAR: ((.74, .74, .72), 1., .36, 'Brushed', 'stamped ground bar over the tape ends'),
    JACKET: ((.013, .0145, .016), 0., .58, 'none', "black jacket; UVs: u round, v along, both in cm, for a fine woven relief"),
    PURPLE: ((.050, .013, .098), 0., .55, 'none', "the AEC's deep purple jacket (Credo); UVs as the black one's"),
    BRAID: ((.70, .70, .68), 1., .42, 'none', 'tinned braid, folded back'),
    WRAP: ((.60, .63, .66), .85, .32, 'Brushed', 'overall foil wrap'),
    FILLER: ((.045, .05, .055), 0., .8, 'none', 'filler at the cut end'),
    FERRULE: ((.62, .60, .55), 1., .3, 'Machined', 'crimp ferrule'),
    BOOT: ((.020, .0195, .019), 0., .58, 'Grain', 'molded strain relief boot'),
    MOLD: ((.026, .03, .034), .1, .42, 'none', 'molded package'),
    LEAD: ((.72, .73, .74), 1., .3, 'none', 'tinned leads and terminations'),
    MARK: ((.2, .22, .24), .1, .62, 'none', 'laser marks: bars only, no words'),
    SUB: ((.03, .05, .04), .05, .5, 'none', 'package substrate'),
    LID: ((.62, .63, .64), 1., .3, 'none', 'plated package lid'),
    IND: ((.10, .10, .105), .1, .6, 'none', 'molded inductor'),
    TAN: ((.42, .33, .24), 0., .55, 'none', 'ceramic capacitor body'),
    RES: ((.03, .032, .036), 0., .45, 'none', 'chip resistor'),
}
GROUPS = {'base': 'stays', 'card': 'down with close.board', 'acc_chip': 'with the card', 'aec_chip': 'with the card', 'cable': 'down with close.board',
          'cover': 'down with close.cover', 'pull': 'down with close.cover'}
K.setup(HD, {g: {} for g in GROUPS}, LOOKS, dark=DARK, screw_mat=STEEL)
UVS = {}                                                              # (group, material) -> corner UVs, in the order of K.STORE

# ------------------------------------------------------------------------------------------------ frame and helpers
H, CARD = L['head'], L['card']
UP, SEAT = -L['close']['cover'], -L['close']['board']                 # how far the open pose lifts the upper half; the card and cable
TIP, HW = H['tip'], H['W'] / 2
D = lambda mm: TIP - mm / 10                                          # a length from the plug's tip, as the drawings dimension it
CARD_Y = CARD['y'] - SEAT                                             # the seated card's middle: 3.9 mm
AXIS = CARD_Y + L['run']['rise']                                      # the seated cable's axis
WALL, SKIN, POCKET = 1.029, 1.084, (.10, .81)                         # inner face of the case walls, floor of the latch's channel, its height
SEAM = .486; GAP = pick(.016, .006)                                  # the page sees the split from 30 cm: a wider one draws as a steady line there


def box(x0, x1, y0, y1, z0, z1, mat, r=.0, b=.006):
    """K.box, its corners never tighter than its edges' bevel"""
    K.box(x0, x1, y0, y1, z0, z1, mat, max(r, b * 1.35) if r else 0, b)


def zy(pts, r=0., n=None):
    """an outline given as (mm from the tip, height in cm), corners rounded by r cm, in the (z, y) plane"""
    P = [(D(d), y) for d, y in pts]
    return round_poly(P, r, n) if r else P


def across(pts, x0, x1, mat, b=.008, r=0., holes=(), lift=0.):
    plate([(z, y + lift) for z, y in zy(pts, r)], [[(z, y + lift) for z, y in h] for h in holes], min(x0, x1), max(x0, x1), mat, 'x', b)


def level(P):
    """tangents and a level frame along a path"""
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T[0], T[-1] = P[1] - P[0], P[-1] - P[-2]
    T /= np.linalg.norm(T, axis=1)[:, None]
    R = np.cross(T, (0, 1, 0)); R /= np.linalg.norm(R, axis=1)[:, None]
    return P, T, R, np.cross(R, T)


def sweep(P, section, mat, scale=None, uv=False):
    """a closed section [(sideways, up)] drawn along a path, capped (section may be a function of the station's number)"""
    P, _, R, U = level(P); f = section if callable(section) else lambda i: section
    n = len(f(0)); V = []
    for i in range(len(P)):
        for a, b in f(i):
            V.append(P[i] + R[i] * a + U[i] * b)
    F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n) for i in range(len(P) - 1) for k in range(n)] + [(i * n + k, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(P) - 1) for k in range(n)]
    V += [P[0], P[-1]]; e = len(V) - 2; m = (len(P) - 1) * n
    F += [(e, (k + 1) % n, k) for k in range(n)] + [(e + 1, m + k, m + (k + 1) % n) for k in range(n)]
    solid(V, F, mat)


def ring(loop, mat, cx, cy, n, warp=None, y_lift=0.):
    """a closed outline [(radius, z)] turned about a cable's axis: a sleeve with a real bore"""
    m = len(loop); V = []
    for r, z in loop:
        for k in range(n):
            a = 2 * pi * k / n; q = r * (warp(a, r, z) if warp else 1)
            V.append((cx + q * cos(a), cy + q * sin(a), z))
    F = []
    for i in range(m):
        j = (i + 1) % m
        for k in range(n):
            p = (k + 1) % n
            F += [(i * n + k, i * n + p, j * n + p), (i * n + k, j * n + p, j * n + k)]
    solid(V, F, mat)


def sleeve(prof, bore, mat, cx, cy, n, warp=None):
    """an outer profile [(radius, z)] with a straight bore through it"""
    ring(list(prof) + [(bore, prof[-1][1]), (bore, prof[0][1])], mat, cx, cy, n, warp)


oval = lambda a, b, n: [(a * cos(2 * pi * k / n), b * sin(2 * pi * k / n)) for k in range(n)]


def stadium(half, r, n):
    """two half circles of radius r whose middles stand `half` either side"""
    q = n // 2; h = [(half + r * cos(-pi / 2 + pi * k / (q - 1)), r * sin(-pi / 2 + pi * k / (q - 1))) for k in range(q)]
    return h + [(-x, -y) for x, y in h]


def track(points, w, y, mat, t=.0018):
    """a trace: a flat strip down a run of (x, z) points, mitred, t tall, on face y (t < 0: on an underside)"""
    P = np.array(points, float)
    keep = np.r_[True, np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-6]; P = P[keep]
    d = np.diff(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; N = np.c_[-d[:, 1], d[:, 0]]
    M = np.vstack([N[:1], N[:-1] + N[1:], N[-1:]]); M /= np.maximum((M * np.vstack([N[:1], N[:-1], N[-1:]])).sum(1), .5)[:, None]
    plate(np.concatenate([P + M * w / 2, (P - M * w / 2)[::-1]]), [], *sorted((y, y + t)), mat, 'y', 0)


def dome(x, y, z, a, h, c, mat, s=1):
    """a bead of solder standing on y"""
    n, m = pick(8, 16), pick(2, 5); V = [(x, y + s * h, z)]; F = []
    for j in range(1, m + 1):
        t = pi / 2 * j / m
        V += [(x + a * sin(t) * cos(2 * pi * k / n), y + s * h * cos(t), z + c * sin(t) * sin(2 * pi * k / n)) for k in range(n)]
    F += [(0, 1 + (k + 1) % n, 1 + k) for k in range(n)]
    for j in range(m - 1):
        o = 1 + j * n
        F += [(o + k, o + (k + 1) % n, o + n + (k + 1) % n) for k in range(n)] + [(o + k, o + n + (k + 1) % n, o + n + k) for k in range(n)]
    o = 1 + (m - 1) * n; V.append((x, y, z)); F += [(len(V) - 1, o + k, o + (k + 1) % n) for k in range(n)]
    solid(V, F, mat)


# ------------------------------------------------------------------------------------------------- the metal, below
def lower_case(kind, x, finned):
    at('base', f'{kind} lower case')
    stop = 10.6 if finned else 4.9
    # one floor from the sled's tip to the back, 1.5 mm deeper under the last 15 mm
    across([(stop - .1, 0), (82.5, 0), (85.3, -.15), (99.95, -.15), (99.95, -.085), (86.4, -.085), (84.2, .10), (stop - .1, .10)], x - WALL, x + WALL, ZINC, .006)
    sled = [(-HW + .02, D(stop)), (-HW + .02, D(3.2)), (-HW + .16, D(2.4)), (-HW + .16, D(1.0)), (HW - .16, D(1.0)), (HW - .16, D(2.4)), (HW - .02, D(3.2)), (HW - .02, D(stop))]
    plate([(x + a, z) for a, z in round_poly(sled, .03)], [], 0, .09, ZINC, 'y', .012)
    for s in (-1, 1):
        # each side wall in two skins: the outer one stops where the latch slides
        across([(stop, .0), (82.5, 0), (85.3, -.15), (99.95, -.15), (99.95, SEAM), (14.2, SEAM), (14.0, .43), (stop, .43)], x + s * (WALL - .012), x + s * SKIN, ZINC, .004)
        across([(stop, .0), (82.5, 0), (85.3, -.15), (99.95, -.15), (99.95, POCKET[0] - .02), (52.3, POCKET[0] - .02), (52.3, SEAM), (14.2, SEAM), (14.0, .43), (stop, .43)], x + s * (SKIN - .001), x + s * HW, ZINC, .008)
        # the ledge the card rests on, clear of the lanes on its underside
        for a, b in ((13, 22), (30, 37), (45, 52)):
            across([(a, .095), (b, .095), (b, CARD_Y - CARD['t'] / 2 - .002), (a, CARD_Y - CARD['t'] / 2 - .002)], x + s * .925, x + s * (WALL + .002), ZINC, .006)
        if finned:                                                      # the cheeks that guide the cage's connector onto the card
            across([(6.2, .085), (stop + .1, .085), (stop + .1, .428), (6.2, .428)], x + s * .965, x + s * (HW - .055), ZINC, .01)
    for d in (42, 56, 68, 78):                                          # floor ribs
        across([(d, .095), (d + .8, .095), (d + .7, .13), (d + .1, .13)], x - WALL + .005, x + WALL - .005, ZINC, .004)
    # the wall across the mouth, to just under the seated card
    across([(stop + .5, .095), (stop + 1.3, .095), (stop + 1.3, CARD_Y - .06), (stop + .5, CARD_Y - .06)], x - WALL + .002, x + WALL - .002, ZINC, .004)
    for s in (-1, 1):
        lathe([(.105, 0), (.105, -.010), (.09, -.018), (.05, -.018)], STEEL, (x + s * .93, -.149, D(87.2)), 'y', pick(18, 36))      # the two rivets under the back


def upper_half(kind, x, finned):
    at('cover', f'{kind} upper half')
    U = UP; stop = 10.6 if finned else 4.9
    ceiling = [(100, 1.12), (90.8, 1.12), (87.4, 1.03 if finned else .85), (84.2, .835), (62, .835), (60.4, .63), (stop, .63)]
    if finned:
        inner = HW - .164
        # floor of the fin field, the deep notch behind it and the step up to the latch. It lies .03 mm under the guard's top (.919): level with it or over it, its end showed as a hairline that flickered. It starts behind the guard's outer slots
        across([(11.25, .916), (82.8, .916), (83.0, .905), (84.2, .905), (87.9, 1.26), (90.2, 1.26), (90.2, 1.195), (100, 1.195)] + ceiling[:-1] + [(10.5, .63)], x - inner - .002, x + inner + .002, NICKEL, .008, lift=U)
        # the guard over the connector, with its four openings
        slot = lambda c, w, a, b: [(x + p, q) for p, q in rect(c - w / 2, c + w / 2, D(b), D(a), w / 2 - .001, pick(5, 9))]
        ear = lambda s: [(x + s * p, D(q)) for p, q in round_poly([(.935, 1.7), (.935, 6.3), (.86, 7.6), (.86, 11.2), (.61, 11.2), (.61, 1.7)], [.1, .06, .06, .1, .12, .12], pick(3, 6))]
        plate([(x + p, q) for p, q in rect(-inner - .002, inner + .002, D(13.2), D(.05), .0)], [slot(-.33, .32, 1.7, 9.8), slot(.33, .32, 1.7, 9.8), ear(1), ear(-1)], .82 + U, .919 + U, NICKEL, 'y', .008)
        side = [(0, .835), (0, 1.11), (10.6, 1.30), (79.4, 1.30), (82.8, .905), (84.2, .905), (87.9, 1.26), (90.2, 1.26), (90.2, 1.195), (100, 1.195)]
        for s in (-1, 1):
            across(side + [(100, .80), (10.55, .80), (10.55, .82), (.6, .82)], x + s * inner, x + s * (SKIN + .002), NICKEL, .008, lift=U)
            across(side + [(100, POCKET[1] + .02), (52.3, POCKET[1] + .02), (52.3, SEAM + GAP), (14.2, SEAM + GAP), (14.0, .436), (10.6, .436), (10.6, .82), (.6, .82)], x + s * SKIN, x + s * HW, NICKEL, .012, lift=U)
            across([(10.6, .436), (14.0, .436), (14.2, SEAM + GAP), (100, SEAM + GAP), (100, .81), (10.6, .81)], x + s * WALL, x + s * (SKIN + .001), NICKEL, .004, lift=U)
            across([(6.2, .434), (10.7, .434), (10.7, .83), (6.2, .83)], x + s * .965, x + s * (HW - .055), NICKEL, .01, lift=U)
        fin_field(x, U)
    else:
        top = [(0, .95), (87.0, .95), (90.2, 1.26), (92.0, 1.26), (92.0, 1.195), (100, 1.195)]
        across([(0, .82)] + top + ceiling[:-1] + [(stop, .63), (stop, .82)], x - WALL - .002, x + WALL + .002, NICKEL, .010, lift=U)
        for s in (-1, 1):
            across([(0, .82)] + top + [(100, SEAM + GAP), (14.2, SEAM + GAP), (14.0, .436), (stop, .436), (stop, .82)], x + s * WALL, x + s * (SKIN + .001), NICKEL, .004, lift=U)
            across([(0, .82)] + top + [(100, POCKET[1] + .02), (52.3, POCKET[1] + .02), (52.3, SEAM + GAP), (14.2, SEAM + GAP), (14.0, .436), (stop, .436), (stop, .82)], x + s * SKIN, x + s * HW, NICKEL, .012, lift=U)
            K.hole(x + s * .57, .95 + U, D(2.3), .042, h=.0016); K.hole(x + s * 1.005, .95 + U, D(4.7), .036, h=.0016)
        # the laser line round the label's field (its text is the maker's own and is left out)
        for a, b, c, d in ((-.9, .9, 10.4, 10.75), (-.9, .9, 73.2, 73.55), (-.9175, -.8825, 13.5, 70), (.8825, .9175, 13.5, 70)):
            box(x + a, x + b, .9498 + U, .9516 + U, D(d), D(c), ETCH, 0, 0)
    # the wall across the mouth, from the ceiling to just over the seated card
    across([(stop + .5, CARD_Y + .065), (stop + 1.3, CARD_Y + .065), (stop + 1.3, .64), (stop + .5, .64)], x - WALL + .002, x + WALL - .002, NICKEL, .004, lift=U)
    # the gasket band ahead of the latch
    d = (88.3, 90.3) if finned else (90.4, 92.1)
    P = round_poly([(-HW - .006, .9), (-HW - .006, 1.275), (HW + .006, 1.275), (HW + .006, .9), (HW - .02, .9), (HW - .02, 1.24), (-HW + .02, 1.24), (-HW + .02, .9)], [0, .05, .05, 0, 0, .03, .03, 0])
    plate([(x + a, b + U) for a, b in P], [], D(d[1]), D(d[0]), RUBBER, 'z', .012)


FIN_X = [-.725, -.435, -.145, .145, .435, .725]


def fin_field(x, U):
    """six fins at 2.90 mm (MSA Fig. 3-20), 1.35 mm at the root and 0.95 at the crest as the open end shows, ramped at both ends"""
    stations = [(13.3, .98, .55), (13.55, 1.0, .85), (14.2, 1.06, 1), (17.0, 1.3, 1), (79.4, 1.3, 1), (82.2, .975, 1), (82.7, .93, .8)]
    for c in FIN_X:
        V, F = [], []; n = 7 if not HD else 9
        for d, h, k in stations:
            r = min(.022, (h - .915) * .4); b = .0675 * k; t = b - (.02 * (h - .915) / .385) * k
            crest = [(t, h - r), (t - r * .3, h - r * .3), (t - r, h), (-t + r, h), (-t + r * .3, h - r * .3), (-t, h - r)] if not HD else [(t, h - r), (t - r * .12, h - r * .5), (t - r * .5, h - r * .12), (t - r, h), (-t + r, h), (-t + r * .5, h - r * .12), (-t + r * .12, h - r * .5), (-t, h - r)]
            for a, y in [(b, .90)] + crest + [(-b, .90)]:
                V.append((x + c + a, y + U, D(d)))
        n = len(crest) + 2
        for i in range(len(stations) - 1):
            for k in range(n):
                p = (k + 1) % n; F += [(i * n + k, i * n + p, (i + 1) * n + p), (i * n + k, (i + 1) * n + p, (i + 1) * n + k)]
        m = (len(stations) - 1) * n
        for k in range(1, n - 1):
            F += [(0, k + 1, k), (m, m + k, m + k + 1)]
        solid(V, F, NICKEL)


# ------------------------------------------------------------------------------------------------ latch, pull, housing
def latch(kind, x, finned):
    """One piece of sheet steel: over the back of the body and down both sides, ending in the slider that opens the cage"""
    at('pull', f'{kind} latch'); U, t = UP, .05; front = 90.6 if finned else 92.4
    for s in (-1, 1):
        plate_ = [(55.2, POCKET[0]), (55.2, POCKET[1] - .012), (front - 3.0, POCKET[1] - .012), (front - 1.3, POCKET[1] + .02), (front - .3, 1.02), (front, 1.18), (front + .4, 1.235), (99.8, 1.235), (99.8, .42), (97.7, .42), (97.1, .36), (97.1, POCKET[0])]
        window = [(74.0, .29), (78.2, .29), (78.2, .62), (74.0, .62)]
        across([(d, y) for d, y in plate_], x + s * (SKIN + .002), x + s * (SKIN + .002 + t), STEEL, .008, holes=[zy(window, .02)], lift=U)
        # the tongue ahead of the slider, ribbed, and the ramp that lifts the cage's springs
        across([(52.7, .30), (55.6, .30), (55.6, .605), (52.7, .605)], x + s * (SKIN + .002), x + s * (SKIN + .042), STEEL, .008, lift=U)
        for k in range(3):
            across([(53.1 + k * .75, .315), (53.45 + k * .75, .315), (53.45 + k * .75, .59), (53.1 + k * .75, .59)], x + s * (SKIN + .03), x + s * (SKIN + .054), STEEL, .006, lift=U)
        xs = lambda q: x + s * (SKIN + .002 + t + q)
        ramp = [(xs(-.01), D(59.6)), (xs(.014), D(61.0)), (xs(.014), D(64.4)), (xs(-.01), D(65.8))]
        plate(ramp, [], .135 + U, .765 + U, STEEL, 'y', .004)
        # the bent tab in the window, over the dark of the case behind it
        box(x + s * (SKIN - .001), x + s * (SKIN + .0035), .292 + U, .618 + U, D(78.15), D(74.05), DARK, 0, 0)
        across([(75.6, .36), (78.3, .36), (78.3, .43), (76.6, .43), (76.6, .50), (78.3, .50), (78.3, .565), (75.6, .565)], x + s * (SKIN + .004), x + s * (SKIN + .046), STEEL, .006, lift=U)
    plate([(x + a, z) for a, z in rect(-HW - .006, HW + .006, D(99.8), D(front + .1), .02)], [], 1.195 + U, 1.247 + U, STEEL, 'y', .012)
    # its rear edge turns down behind the body, and two tails run back into the pull
    for s in (-1, 1):
        box(x + s * .60, x + s * 1.02, 1.20 + U, 1.238 + U, D(103.2), D(99.5), STEEL, .02, .006)


def pull(kind, x):
    """The pull: a flat black loop as wide as the plug, its two rails dipping over the housing to a thumb pad with ribs"""
    at('pull', f'{kind} pull'); U = UP; w = 1.14
    P = lambda pts, r, n=None: [(x + a, z) for a, z in round_poly([(a, D(d)) for a, d in pts], r, n or pick(5, 9))]
    y0, y1 = 1.16, 1.29
    # front bar, molded round the latch's tails
    plate(P([(-w + .03, 100.35), (w - .03, 100.35), (w, 101.4), (w, 104.9), (.86, 104.9), (.86, 103.6), (-.86, 103.6), (-.86, 104.9), (-w, 104.9), (-w, 101.4)], [.05, .05, .05, 0, 0, .12, .12, 0, 0, .05]), [], y0 + U, y1 + U, PULL, 'y', .035, n=pick(2, 4))
    # the rails: down onto the housing and up again
    c = (y0 + y1) / 2
    path = K.spline([(D(103.9), c), (D(107.0), c - .002), (D(110.5), c - .045), (D(114.0), c - .072), (D(117.5), c - .045), (D(121.0), c - .002), (D(124.6), c)], pick(3, 6))
    for s in (-1, 1):
        K.strap([(x + s * (w + .86) / 2, y + U, z) for z, y in path], w - .86 - .001, y1 - y0 - .001, PULL, bend=0, b=.035)
    # the pad: a rim round a recess, ribs in the recess
    out = [(-w, 123.2), (-.86, 123.2), (-.86, 126.0), (.86, 126.0), (.86, 123.2), (w, 123.2), (w, 138.4), (-w, 138.4)]
    r = [0, 0, .2, .2, 0, 0, .72, .72]
    n = pick(8, 14)
    plate(P(out, r, n), [], y0 + U, y1 - .045 + U, PULL, 'y', .035, n=pick(2, 4))
    plate(P(out, r, n), [P([(-.80, 127.6), (.80, 127.6), (.80, 136.6), (-.80, 136.6)], [.14, .14, .44, .44], n)], y1 - .085 + U, y1 + U, PULL, 'y', .032, n=pick(2, 4))
    for k in range(4):
        plate(P([(-.5, 129.3 + 1.6 * k), (.5, 129.3 + 1.6 * k), (.5, 130.0 + 1.6 * k), (-.5, 130.0 + 1.6 * k)], .024, 4), [], y1 - .06 + U, y1 - .014 + U, PULL, 'y', .014)


def housing(kind, x, r_boot, r_wrap):
    """The molded block behind the body: a rounded box, 11.5 mm tall, that opens about the cable's axis"""
    w, lo, hi, t, r = 1.08, -.09, 1.06, .1, .30
    a0, a1 = D(100.05), D(120.2); n = pick(8, 14)
    for g, name, s, dy in (('base', 'housing lower half', -1, 0), ('cover', 'housing upper half', 1, UP)):
        at(g, f'{kind} {name}'); edge = lo if s < 0 else hi; mid = AXIS + s * .0015
        outer = round_poly([(-w, mid), (-w, edge), (w, edge), (w, mid)], [0, r, r, 0], n)
        inner = round_poly([(w - t, mid), (w - t, edge - s * t), (-w + t, edge - s * t), (-w + t, mid)], [0, r - t, r - t, 0], n)
        plate([(x + a, b + dy) for a, b in outer + inner], [], a1, a0, HOUSE, 'z', .03, n=pick(2, 4))
        # an end wall each side with a half-round seat for the cable's wrap and for the boot
        for z0, z1, seat in ((a0 - .12, a0 - .01, r_wrap), (a1 + .01, a1 + .17, r_boot)):
            arc = [(seat * cos(pi * k / 20), s * seat * sin(pi * k / 20)) for k in range(21)]
            half = round_poly([(w - .02, mid), (w - .02, edge - s * .012), (-w + .02, edge - s * .012), (-w + .02, mid)], [0, r - .02, r - .02, 0], n)
            plate([(x + a, b + dy) for a, b in half + [(-a, AXIS + s * max(.0015, abs(b))) for a, b in arc]], [], z0, z1, HOUSE, 'z', .004)
        if s < 0:                                                      # screw bosses with brass-coloured inserts would hide in here: two plain ones
            for q in (-1, 1):
                lathe([(.105, 0), (.105, .33), (.09, .345), (.045, .345), (.045, .28)], HOUSE, (x + q * .82, lo + t - .02, D(110)), 'y', pick(16, 32))


# ---------------------------------------------------------------------------------------------- the card and its parts
def card(h, i):
    x, kind = h['x'], h['kind'].upper(); at('card', f'{kind} card'); y, t = CARD['y'], CARD['t']; top, bot = y + t / 2, y - t / 2
    a, n, b = CARD['w'] / 2, CARD['neck'] / 2, CARD['body'] / 2; n0, n1 = CARD['neckAt']; f, r = CARD['front'], CARD['rear']
    half = [(a, f), (a, n0 + (a - n)), (n, n0), (n, n1), (b, n1 - (b - n)), (b, r)]
    outline = [(x + p, q) for p, q in half] + [(x - p, q) for p, q in half[::-1]]
    b_ = pick(.008, .016)
    plate(outline, [], bot + pick(.004, .0008), top - pick(.004, .0008), EDGE, 'y', b_, n=1)
    # the two mask faces, pulled back from the cut edge (on the page out to it: a rim finer than a pixel breaks into dots): sheets, the top one with the picture's own coordinates
    loop = K.inset(K.ccw(K.tidy(outline)), pick(.0015, b_ + .002))
    for yy, mat in ((top, MASK), (bot, UNDER)):
        T = K.cap(loop, [len(loop)]); P = np.c_[loop[:, 0], np.full(len(loop), yy), loop[:, 1]][T[:, ::-1] if mat == MASK else T]
        N = np.zeros_like(P); N[..., 1] = 1 if mat == MASK else -1
        if (np.cross(P[0, 1] - P[0, 0], P[0, 2] - P[0, 0])[1] > 0) != (mat == MASK):
            P = P[:, ::-1]
        K.put(P, N, mat)
        if mat == MASK:
            UVS.setdefault(('card', MASK), []).append(np.stack([(i + (P[..., 0] - x + 1) / 2) / 3, (f - P[..., 2]) / (f - r) if HD else (P[..., 2] - r) / (f - r)], -1))      # the page's loader reads a picture from its foot, Unreal from its head
    face = {'top': (top, 1), 'bottom': (bot, -1)}
    at('card', f'{kind} contacts')
    for p in L['pads']:
        s0, s1 = L['padSpan'][p['kind']]; yy, s = face[p['face']]; w = L['padW'][1 if p['kind'] == 'p' else 0]
        plate([(x + p['x'] + q, z) for q, z in rect(-w / 2, w / 2, f - s1, f - s0, .006, 2)], [], *sorted((yy - s * .001, yy + s * .0032)), GOLD, 'y', .0014 if HD else 0)
    at('card', f'{kind} traces')
    for lane in h['lanes']:
        for run in lane['runs']:
            yy, s = face[run['face']]; track(run['points'], L['traceW'], yy, TRACE, s * .0012)
        for vx, vz in lane['vias']:
            for yy, s in face.values():
                plate(disc(vx, vz, .021, pick(12, 24)), [disc(vx, vz, .009, pick(6, 14))], *sorted((yy - s * .0008, yy + s * .0028)), LAND, 'y', 0)
                plate(disc(vx, vz, .0095, pick(6, 14)), [], *sorted((yy - s * .001, yy + s * .0006)), DARK, 'y', 0)
    if h['supply']:
        track(h['supply'], L['supplyW'], top, TRACE, .0012)
    for p in h['parts']:
        small(kind, p, top)
    chip(h, top)


def chip2(x, z, y, w, d, h, body):
    """a two-ended chip part, long along z, on its two lands"""
    for s in (-1, 1):
        plate(rect(x - w * .6, x + w * .6, z + s * d * .5 - .021, z + s * d * .5 + .021), [], y - .0006, y + .0022, LAND, 'y', 0)
        box(x - w / 2, x + w / 2, y + .002, y + h, z + s * (d / 2 - .011) - .011, z + s * (d / 2 - .011) + .011, LEAD, 0, .003)
    box(x - w / 2 + .0015, x + w / 2 - .0015, y + .003, y + h - .0015, z - d / 2 + .015, z + d / 2 - .015, body, 0, .002)


def small(kind, p, y):
    x, z, w, d = p['x'], p['z'], p['w'], p['d']; k = p['part']; at('card', f'{kind} {k}')
    if k in ('cap', 'resistor'):
        chip2(x, z, y, w, d, .05 if k == 'cap' else .034, TAN if k == 'cap' else RES)
    elif k == 'memory':                                                # the ID memory: a small leaded package
        for s in (-1, 1):
            for j in range(4):
                zz = z + (j - 1.5) * .05
                box(x + s * (w / 2 - .004) - .011, x + s * (w / 2 - .004) + .011, y - .0006, y + .011, zz - .010, zz + .010, LEAD, 0, .002)
        box(x - w / 2 + .012, x + w / 2 - .012, y + .004, y + .072, z - d / 2, z + d / 2, MOLD, .014, .010)
        plate(disc(x - w / 2 + .032, z + d / 2 - .025, .009, 10), [], y + .0715, y + .0728, MARK, 'y', 0)
    elif k == 'inductor':
        box(x - w / 2, x + w / 2, y + .006, y + .16, z - d / 2 + .012, z + d / 2 - .012, IND, .014, .014)
        for s in (-1, 1):
            box(x - w / 2 + .015, x + w / 2 - .015, y - .0006, y + .115, *sorted((z + s * d / 2, z + s * (d / 2 - .016))), LEAD, 0, .004)
    elif k == 'oscillator':                                            # a metal-lidded can on a ceramic base, four pads
        for a in (-1, 1):
            for c in (-1, 1):
                box(x + a * (w / 2 - .028) - .03, x + a * (w / 2 - .028) + .03, y - .0006, y + .008, z + c * (d / 2 - .03) - .034, z + c * (d / 2 - .03) + .034, LEAD, 0, .002)
        box(x - w / 2, x + w / 2, y + .006, y + .045, z - d / 2, z + d / 2, MOLD, .008, .005)
        box(x - w / 2 + .016, x + w / 2 - .016, y + .044, y + .066, z - d / 2 + .016, z + d / 2 - .016, LID, .014, .009)


def chip(h, y):
    c = h['chip']
    if not c:
        return
    x, z, w, d, hh = c['x'], L['chipZ'], c['w'], c['d'], c['h']
    if h['kind'] == 'acc':                                             # the redriver: a molded package with flat leads on four sides
        at('acc_chip', 'ACC redriver')
        for s in (-1, 1):
            for i in range(11):
                t = (i - 5) * .056
                box(x + t - .013, x + t + .013, y - .0006, y + .012, *sorted((z + s * (d / 2 + .018), z + s * (d / 2 - .05))), LEAD, 0, .002)
            for i in range(8):
                t = (i - 3.5) * .06
                box(*sorted((x + s * (w / 2 + .018), x + s * (w / 2 - .05))), y - .0006, y + .012, z + t - .013, z + t + .013, LEAD, 0, .002)
        box(x - w / 2 + .012, x + w / 2 - .012, y + .004, y + hh, z - d / 2 + .012, z + d / 2 - .012, MOLD, .006, .012)
        plate(disc(x - w / 2 + .075, z + d / 2 - .075, .022, pick(14, 28)), [], y + hh - .001, y + hh + .0014, MARK, 'y', 0)
        for j, q in enumerate((.16, .11, .2)):
            box(x - .02 - q / 2, x - .02 + q / 2, y + hh - .001, y + hh + .0014, z - .1 + j * .075 - .011, z - .1 + j * .075 + .011, MARK, 0, 0)
        return
    at('aec_chip', 'AEC retimer')                                      # the retimer: a lidded flip-chip package
    n = pick(18, 34); m = pick(9, 17)                                  # the outer row of balls, all that shows under it
    for i in range(n):
        for s in (-1, 1):
            ball(x + (i - (n - 1) / 2) * (w - .1) / (n - 1), y, z + s * (d / 2 - .045))
    for j in range(1, m - 1):
        for s in (-1, 1):
            ball(x + s * (w / 2 - .045), y, z + (j - (m - 1) / 2) * (d - .1) / (m - 1))
    box(x - w / 2 + .09, x + w / 2 - .09, y - .0006, y + .026, z - d / 2 + .09, z + d / 2 - .09, DARK, 0, 0)
    s0, s1 = y + .025, y + .115; lw, ld = 1.5, .70
    box(x - w / 2, x + w / 2, s0, s1, z - d / 2, z + d / 2, SUB, .012, .006)
    box(x - lw / 2 - .012, x + lw / 2 + .012, s1 - .001, s1 + .010, z - ld / 2 - .012, z + ld / 2 + .012, DARK, .03, 0)
    lid = y + hh
    box(x - lw / 2, x + lw / 2, s1 + .006, lid - .022, z - ld / 2, z + ld / 2, LID, .035, .012)
    box(x - lw / 2 + .05, x + lw / 2 - .05, lid - .023, lid, z - ld / 2 + .05, z + ld / 2 - .05, LID, .03, .010)      # its raised crown
    for j, q in enumerate((.3, .2, .36)):
        box(x - .15 - q / 2, x - .15 + q / 2, lid - .001, lid + .0014, z - .11 + j * .085 - .014, z - .11 + j * .085 + .014, MARK, 0, 0)
    plate(disc(x - lw / 2 + .11, z + ld / 2 - .11, .024, pick(14, 28)), [], lid - .001, lid + .0014, MARK, 'y', 0)
    for i in range(9):
        for s in (-1, 1):
            chip0(x + (i - 4) * .165, z + s * (ld / 2 + .069), s1, True)
    for i in range(3):
        for s in (-1, 1):
            chip0(x + s * (lw / 2 + .095), z + (i - 1) * .2, s1, False)


def ball(x, y, z, r=.0155):
    lathe([(.009, -.0006), (r, .008), (r, .017), (.009, .026)], SOLDER, (x, y, z), 'y', pick(7, 16))


def chip0(x, z, y, along):
    """a 0.6 x 0.3 mm capacitor on a package"""
    f = (lambda a, b: (x - a, x + a, z - b, z + b)) if along else (lambda a, b: (x - b, x + b, z - a, z + a))
    X = f(.02, .0135); box(X[0], X[1], y - .0008, y + .026, X[2], X[3], TAN, 0, 0)
    for s in (-1, 1):
        q = s * .024
        X = (x + q - .007, x + q + .007, z - .015, z + .015) if along else (x - .015, x + .015, z + q - .007, z + q + .007)
        box(X[0], X[1], y - .0008, y + .028, X[2], X[3], LEAD, 0, 0)


# ------------------------------------------------------------------------------------------------- pairs and cable
def path_from(P, z0, z1=None):
    """the part of a path between two depths, with points at both"""
    P = np.array(P, float); z = P[:, 2]
    cut = lambda q: np.array([np.interp(-q, -z, P[:, k]) for k in range(3)])
    keep = P[(z < z0 - 1e-6) & (z > (z1 if z1 is not None else -1e9) + 1e-6)]
    Q = np.vstack([[cut(z0)], keep] + ([[cut(z1)]] if z1 is not None else []))
    return Q[np.r_[True, np.linalg.norm(np.diff(Q, axis=0), axis=1) > 1e-5]]


def resample(P, step):
    P = np.array(P, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(2, int(round(s[-1] / step)) + 1); q = np.linspace(0, s[-1], n)
    Q = np.array([np.interp(q, s, P[:, k]) for k in range(3)]).T
    for _ in range(2):
        Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    return Q


def pairs(h):
    x, kind, T = h['x'], h['kind'].upper(), h['twinax']; d, c = T['diel'], T['cond']; dr = .0175 * d / .036
    rear, term = CARD['rear'], L['z']['term']; top, bot = CARD['y'] + CARD['t'] / 2, CARD['y'] - CARD['t'] / 2
    mouth = L['run']['from'] - .35
    strip = rear - .19                                                 # the tape starts here; the insulation runs on to the card's edge
    for lane in h['lanes']:
        s = 1 if lane['face'] == 'top' else -1; f = top if s > 0 else bot; P = lane['pair']; lx = lane['x']; at('card', f'{kind} pairs')
        Q = resample(path_from(P, strip, mouth), pick(.075, .035))
        n = pick(14, 26); turn = 3 if not HD else 2
        base = np.array(stadium(d, d + .0045, n))
        def lap(i):                                                    # the tape is wound on: its lap climbs the pair as a small step
            k = (np.arange(n) + i * n / pick(9, 20)) % n / n
            return base * (1 + .055 * (1 - k))[:, None]
        sweep(Q, lap, TAPE)
        ins = path_from(P, rear - .015, strip - .05)
        for q in (-1, 1):
            sweep(ins, [(a + q * d, b) for a, b in oval(d, d, pick(10, 20))], INSUL)
            y0 = P[0][1]
            sweep([(lx + q * d, y0, rear - .02), (lx + q * d, y0, rear + .012), (lx + q * d * .97, (y0 + f + s * c) / 2, rear + .045), (lx + q * d * .94, f + s * (c + .0015), rear + .08), (lx + q * d * .94, f + s * (c + .0015), term + .05)], oval(c, c, pick(6, 14)), COPPER)
            plate(rect(lx + q * d * .94 - .0165, lx + q * d * .94 + .0165, rear + .045, term + .075, .004, 2), [], *sorted((f - s * .0008, f + s * .003)), LAND, 'y', 0)
            dome(lx + q * d * .94, f + s * .0025, rear + .125, .0155, c * 2 + .006, .055, SOLDER, s)
        # the drain leaves the tape between the insulations and goes down to its own ground land, on the centre's side
        g = lx - math.copysign(.09, lx - x)
        yd = P[0][1] + s * math.sqrt((d + dr) ** 2 - d ** 2)
        sweep([(lx, yd, strip - .03), (lx, yd, rear - .05), (lx + (g - lx) * .5, yd - s * .012, rear + .0), (g, f + s * (dr + .02), rear + .05), (g, f + s * (dr + .002), rear + .085), (g, f + s * (dr + .002), term + .03)], oval(dr, dr, pick(6, 14)), DRAIN)
        plate(rect(g - .024, g + .024, rear + .045, term + .06, .006, 2), [], *sorted((f - s * .0008, f + s * .003)), LAND, 'y', 0)
        dome(g, f + s * .0025, rear + .125, .021, dr * 2 + .006, .05, SOLDER, s)
    at('card', f'{kind} ground bars')
    for s, f in ((1, top), (-1, bot)):
        yb = CARD['y'] + s * (CARD['t'] / 2 + 2 * d + .0072); z0, z1 = strip - .03, strip - .15
        box(x - .875, x + .875, *sorted((yb, yb + s * .014)), z1, z0, BAR, .01, .004)
        for q in (-.905, 0, .905):                                     # three arms down to the card
            w = .035 if q else .05; o = [(z0 - .02, yb), (rear - .03, yb), (rear + .05, f + s * .003), (rear + .15, f + s * .003), (rear + .15, f + s * .015), (rear + .055, f + s * .015), (rear - .024, yb + s * .013), (z0 - .02, yb + s * .013)]
            plate(o, [], x + q - w, x + q + w, BAR, 'x', .003)
            plate(rect(x + q - w - .012, x + q + w + .012, rear + .04, rear + .18, .006, 2), [], *sorted((f - s * .0008, f + s * .0032)), LAND, 'y', 0)
            if q:                                                      # the outer arms stand past the bar's ends: a tail joins them
                box(x + q - .035, x + q + .035, *sorted((yb + s * .0005, yb + s * .0135)), z1, z0, BAR, .008, .003)


def cable(h):
    x, kind, T = h['x'], h['kind'].upper(), h['twinax']; j = T['jacket']; P = np.array(h['cable'], float); cy = P[0][1]
    Z0 = L['run']['from']; n = pick(40, 72); at('cable', f'{kind} cable end')
    reach = j - .069; bore = j - .045
    sleeve([(reach + .013, Z0 + .012), (reach + .017, Z0), (reach + .017, Z0 - .62)], reach + .004, WRAP, x, cy, n)
    # braid folded back over the jacket's end, then the ferrule pressed over the fold
    e = Z0 - .30
    m = pick(48, 144)
    weave = lambda a, r, z: 1 + (.012 if HD else .005) * (1 if (round(a / (2 * pi) * m) + round((z - e) / (.022 if HD else .03))) % 2 else -1) * (r > j)
    zz = np.linspace(e, e - .62, pick(14, 36))
    sleeve([(j - .03, e + .012)] + [(j + .017, z) for z in zz], bore - .004, BRAID, x, cy, m, weave)
    hexed = lambda a, r, z: (1 - .05 * (1 - abs(cos(3 * a))) if r > j + .03 else 1)
    f0, f1 = e - .10, e - .46
    sleeve([(j + .035, f0), (j + .062, f0 - .012), (j + .066, f0 - .03), (j + .066, f1 + .03), (j + .062, f1 + .012), (j + .035, f1)], j + .012, FERRULE, x, cy, pick(48, 96), hexed)
    at('cable', f'{kind} jacket')
    J = path_from(P, e - .02)
    if HD:
        J = np.array(K.spline(J.tolist(), 3))
    tube_uv(J, j, PURPLE if h['kind'] == 'aec' else JACKET, pick(36, 64))
    # the boot: a sleeve out of the housing, a shoulder, the collar with its flex grooves, an easy end
    at('cable', f'{kind} boot'); r0, r1 = (.53, .60) if j > .4 else (.43, .50)
    prof = [(r0 + .03, D(117.0)), (r0 + .03, D(118.4)), (r0, D(118.45)), (r0, D(133.6)), (r0 + .012, D(134.6)), (r1 - .012, D(138.0)), (r1, D(138.9))]
    for k in range(5):
        z = 141.2 + 2.3 * k
        prof += [(r1, D(z - .45)), (r1 - .018, D(z - .22)), (r1 - .024, D(z)), (r1 - .018, D(z + .22)), (r1, D(z + .45))]
    prof += [(r1, D(153.6)), (r1 - .018, D(154.4)), (r1 - .055, D(154.9)), (j + .02, D(155.0))]
    sleeve(prof, j - .004, BOOT, x, cy, pick(44, 80))
    # the cut end, far out of the picture: what is inside the cable, clean
    at('cable', f'{kind} cut end'); C, T_, R, U = level(P); c, t, r, u = C[-1], T_[-1], R[-1], U[-1]
    def cap(sec, h0, h1, mat):
        a = [c + t * h0 + r * p + u * q for p, q in sec]; b = [c + t * h1 + r * p + u * q for p, q in sec]; m = len(sec)
        F = [(k, (k + 1) % m, m + (k + 1) % m) for k in range(m)] + [(k, m + (k + 1) % m, m + k) for k in range(m)] + [(0, k + 1, k) for k in range(1, m - 1)] + [(m, m + k, m + k + 1) for k in range(1, m - 1)]
        solid(a + b, F, mat)
    cap(oval(j - .035, j - .035, 32), -.031, .003, BRAID); cap(oval(j - .055, j - .055, 32), -.028, .006, FILLER)
    d = T['diel']
    for lane in h['lanes']:
        q = np.array(lane['pair'][-1]) - path_at(P, lane['pair'][-1][2]); a, b = q[0], q[1]
        cap([(a + p, b + v) for p, v in stadium(d, d + .004, 14)], -.025, .009, TAPE)
        for s in (-1, 1):
            cap([(a + s * d + p, b + v) for p, v in oval(d * .93, d * .93, 10)], -.022, .012, INSUL)
            cap([(a + s * d + p, b + v) for p, v in oval(T['cond'], T['cond'], 8)], -.019, .015, COPPER)


def path_at(P, z):
    return np.array([np.interp(-z, -P[:, 2], P[:, k]) for k in range(3)])


def tube_uv(P, r, mat, n):
    """a jacket: a round tube with its own coordinates, u round it and v along it, both in cm"""
    P, _, R, U = level(P); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    a = 2 * pi * np.arange(n + 1) / n; c, q = np.cos(a), np.sin(a)
    V = P[:, None] + R[:, None] * (r * c)[None, :, None] + U[:, None] * (r * q)[None, :, None]; N = R[:, None] * c[None, :, None] + U[:, None] * q[None, :, None]
    round_ = round(2 * pi * r * 10) / 10                               # a whole number of tenths round, so the relief meets itself
    W = np.stack(np.broadcast_arrays((a / (2 * pi) * round_)[None, :], s[:, None]), -1)
    i, k = np.meshgrid(np.arange(len(P) - 1), np.arange(n), indexing='ij'); i, k = i.ravel(), k.ravel()
    A = [((i, k), (i, k + 1), (i + 1, k + 1)), ((i, k), (i + 1, k + 1), (i + 1, k))]
    f = lambda X: np.concatenate([np.stack([X[g] for g in t], 1) for t in A])
    PP, NN, UU = f(V), f(N), f(W)
    g = np.cross(PP[:, 1] - PP[:, 0], PP[:, 2] - PP[:, 0]); flip = (g * NN[:, 0]).sum(1) < 0
    PP[flip], NN[flip], UU[flip] = PP[flip][:, ::-1], NN[flip][:, ::-1], UU[flip][:, ::-1]
    K.put(PP, NN, mat); UVS.setdefault((K.CTX['group'], mat), []).append(UU)


# ------------------------------------------------------------------------------------------------------------- build
for i, h in enumerate(L['heads']):
    kind, x, finned, j = h['kind'].upper(), h['x'], h['top'] == 'finned', h['twinax']['jacket']
    lower_case(kind, x, finned)
    upper_half(kind, x, finned)
    latch(kind, x, finned)
    pull(kind, x)
    r0 = .53 if j > .4 else .43
    housing(kind, x, r0 + .003, j + .02)
    card(h, i)
    pairs(h)
    cable(h)
    # shut, the pairs must lie inside the body: under its ceiling, over its floor
    for lane in h['lanes']:
        for px, py, pz in lane['pair']:
            y, d = py - SEAT, (TIP - pz) * 10; roof = .63 if d < 60.4 else .835 if d < 84.2 else .835 + (d - 84.2) * (.195 / 3.2) if finned and d < 87.4 else .85 + max(0, d - 87.4) * .08 if d < 90.8 else 1.12
            e = h['twinax']['diel'] * 1.12
            if d < 95 and (y + e > roof + .001 or y - e < (.10 if d < 84 else -.08)):
                FAIL.append(f'{kind} {lane["name"]}: the shut pair leaves the body at {d:.1f} mm, {y - e:.3f} to {y + e:.3f}, roof {roof:.3f}')

# --------------------------------------------------------------------------------------------------- checks and files
where = lambda P: ' '.join(f'{c}[{a:.3f},{b:.3f}]' for c, a, b in zip('xyz', P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)))
S = K.SOLIDS
for (g, m), (P, _) in K.STORE.items():
    if not all(np.isfinite(p).all() for p in P):
        FAIL.append(f'a corner without a place: {g} / {m}')
for area, (a, b, n) in K.shared_faces(2e-3):
    FAIL.append(f'shared face {area * 100:.2f} mm2 facing {n}: {S[a][1]} / {S[a][2]} {where(S[a][3])} and {S[b][1]} / {S[b][2]} {where(S[b][3])}')
for word, q, n in K.floating([('base', ['base']), ('card', ['card', 'acc_chip', 'aec_chip']), ('cable', ['cable']), ('upper', ['cover', 'pull'])], .012):
    if n < 5:                                                          # each plug is a piece of its own (its jacket, an open tube, is not counted)
        FAIL.append(f'floating in {word} ({n} solids): {q[1]} / {q[2]} {where(q[3])}')


def mesh(name, P, N, mat, uv):
    P, N = P.reshape(-1, 3), N.reshape(-1, 3); B = np.c_[P[:, 0], -P[:, 2], P[:, 1]] * .01
    _, first, inv = np.unique(np.round(B / 1e-8).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    me = bpy.data.meshes.new(name); n = len(inv) // 3
    me.vertices.add(len(first)); me.vertices.foreach_set('co', B[first].astype(np.float32).ravel())
    me.loops.add(len(inv)); me.loops.foreach_set('vertex_index', inv.astype(np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(n, bool))
    if uv is None and HD:                                              # box-projected, one unit per 10 cm, as the other kits carry
        a = np.abs(N).argmax(1); Q = P / 10
        uv = np.where((a == 0)[:, None], Q[:, [2, 1]], np.where((a == 1)[:, None], Q[:, [0, 2]], Q[:, [0, 1]]))
    if uv is not None:                                                 # Blender's v runs up and glTF's down: the file carries the v given here
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.c_[uv[:, 0], 1 - uv[:, 1]].astype(np.float32).ravel())
    me.update(calc_edges=True); me.normals_split_custom_set(np.c_[N[:, 0], -N[:, 2], N[:, 1]].astype(np.float32).tolist()); me.materials.append(mat)
    return me


bpy.ops.wm.read_factory_settings(use_empty=True)
slug = lambda m: {MASK: 'board', ZINC: 'shell', NICKEL: 'lid', HOUSE: 'backshell', PULL: 'pull', STEEL: 'latch'}.get(m) or ''.join(c if c.isalnum() else '-' for c in m.lower()).strip('-')
mats, info, objs = {}, {g: {'moves': w, 'meshes': {}, 'triangles': 0} for g, w in GROUPS.items()}, {g: [] for g in GROUPS}
for (g, m), (P, N) in sorted(K.STORE.items()):
    P, N = np.concatenate(P), np.concatenate(N); uv = UVS.get((g, m)); uv = np.concatenate(uv).reshape(-1, 2) if uv else None
    if uv is not None and len(uv) != len(P) * 3:
        FAIL.append(f'coordinates of {g} / {m}: {len(uv)} for {len(P) * 3} corners')
    mats[m] = mats.get(m) or K.material(m)
    name = f'copper-hardware_{g}_{slug(m)}'; o = bpy.data.objects.new(name, mesh(name, P, N, mats[m], uv)); bpy.context.collection.objects.link(o)
    o['kit'] = True; objs[g].append(o); info[g]['meshes'][m] = len(P); info[g]['triangles'] += len(P)
if not HD:
    root = bpy.data.objects.new('copper-hardware_metadata', None); bpy.context.collection.objects.link(root)
    for k, v in {'ifxMechanical': True, 'units': 'm', 'nativeFootprintCm': [H['W'], 10.0], 'basis': 'Three copper cable plugs at true length, one end of each; shells after the OSFP MSA and the cited parts, insides representative.',
                 'lidTreatment': 'Taken apart straight up; the page closes them.', 'staticGeometry': 'All hardware meshes authored in Blender (copper-cable-kit.py) from the page\'s own layout.', 'runtimeExceptions': 'Animated teaching signals, caption sprites, hotspot/UI indicators, the card\'s picture, the jackets\' relief and lighting.'}.items():
        root[k] = v
opts = dict(export_format='GLB', export_apply=False, export_yup=True, export_extras=True, export_normals=True, export_texcoords=True, export_animations=False, export_cameras=False, export_lights=False)
files = []
FILES = {'base': ['base'], 'card': ['card', 'acc_chip', 'aec_chip'], 'cable': ['cable'], 'cover': ['cover'], 'pull': ['pull']} if HD else {'web': list(GROUPS)}
for word, groups in FILES.items():
    own = [o for g in groups for o in objs[g]]
    if HD:                                                             # one mesh a material, named as it, at the root
        for o in bpy.data.objects:
            o.select_set(False)
        by = {}
        for o in own:
            by.setdefault(o.data.materials[0].name, []).append(o)
        own = []
        for m, same in by.items():
            if len(same) > 1:
                for o in bpy.context.selected_objects:
                    o.select_set(False)
                for o in same:
                    o.select_set(True)
                bpy.context.view_layer.objects.active = same[0]; bpy.ops.object.join()
            same[0].name = same[0].data.name = m; own.append(same[0])
    for o in bpy.data.objects:
        o.select_set(o in own or (not HD and o.type == 'EMPTY'))
    path = OUT / (f'copper-cable-{word}{"-hd" if HD else ""}.glb'); bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, **opts)
    if HD:
        for o in own:
            o.name = f'{word} {o.name}'
    files.append({'file': path.name, 'layers': groups, 'bytes': path.stat().st_size, 'triangles': sum(info[g]['triangles'] for g in groups)})
m_ = lambda v: [round(float(q) / 100, 6) for q in v]
total = sum(i['triangles'] for i in info.values())
doc = {'kit': 'copper-cable', 'detail': DETAIL, 'frame': 'metres, +Y up, x across the plugs, the host at +z; the taken apart pose', 'files': files, 'triangles': total, 'close_m': {k: v / 100 for k, v in L['close'].items()}, 'layers': info,
       'looks': {k: {'base_color_linear': list(c), 'metallic': m, 'roughness': q, 'finish': f, 'what': w} for k, (c, m, q, f, w) in LOOKS.items() if any(k == mm for _, mm in K.STORE)},
       'parts': [{'name': k, 'layer': p['group'], 'triangles': p['triangles'], 'materials': sorted(p['materials']), 'bounds_m': {'lo': m_(p['lo']), 'hi': m_(p['hi'])}} for k, p in K.PARTS.items()], 'failures': FAIL}
(OUT / f'kit-{DETAIL}.json').write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8')
for f in FAIL[:60]:
    print('COPPER_CABLE_FAIL', f)
print('COPPER_CABLE', DETAIL, total, {g: i['triangles'] for g, i in info.items()}, [(f['file'], round(f['bytes'] / 1e6, 2)) for f in files], len(FAIL), 'failures')
by_mat = {}
for (g, m), (P, N) in K.STORE.items():
    by_mat[f'{g}/{m}'] = sum(len(p) for p in P)
print('COPPER_CABLE largest', sorted(by_mat.items(), key=lambda q: -q[1])[:14])
if FAIL:
    raise SystemExit(1)
print('COPPER_CABLE_DONE')
