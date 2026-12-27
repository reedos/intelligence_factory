"""The OSFP housings of level 6 (the twin-port module: base, finned lid, flat lid, latch slider) and of level 8 (the 800ZR coherent
module: lower case, lid, collar, DSP stiffener), one script for both builds (12/26/2026, close-up review D5).
  blender -b --factory-startup --python-exit-code 1 -P tools/blender/module-housing-kit.py -- <out dir> web|hd
Read off public pictures, drawn here from scratch: NVIDIA's MMS4A00 drawings (pages 14 to 18 of its data sheet: options 1 and 2 finned,
option 3 flat) for the slider, its tongue and windows, the guard and its slots, the parting line, the vent slot row, the label field and
the screws under the case; photographs of shipping 800G ZR modules for the coherent case's sheet collar and flush fasteners. What the site
settled earlier stays: the open-top fin field and envelope (OSFP MSA Figs. 3-4, 3-8, 3-20), the lid's scoop, the pull tab.
Every dimension below is in millimetres in the module file's own frame: x toward the fiber end (card end -53.9), y up from the case's
underside, z across. `web` and `hd` differ only in the steps of curves and bevels. Checks: closed solids, no two materials in one plane,
nothing floating. Files: housing-<group>-<detail>.glb, a mesh a material, and kit-<detail>.json."""
import json, math, pathlib, sys
import bpy
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import kit_solids as K

out, detail = pathlib.Path(sys.argv[sys.argv.index('--') + 1]), sys.argv[sys.argv.index('--') + 2]
out.mkdir(parents=True, exist_ok=True)
HD = detail == 'hd'
pick = lambda web, hd: hd if HD else web
SHELL, CASE, LID, LATCH, COLLAR, SCREW, SHADE, RECESS, STIFF = ('Housing satin nickel', 'Housing die-cast case', 'Housing plated lid', 'Latch slider steel',
    'Collar sheet steel', 'Housing screw steel', 'Housing recess shade', 'Housing recess metal', 'DSP stiffener nickel')
LOOKS = {   # linear colour, metallic, roughness, finish word, what it is
    SHELL: ((.60, .60, .59), 1, .42, 'Blast', 'both halves of the level 6 module: die-cast, plated satin nickel'),
    CASE: ((.60, .60, .59), 1, .46, 'Blast', 'the coherent module\'s lower case: one casting, bead-blasted and plated'),
    LID: ((.60, .60, .59), 1, .42, 'Blast', 'the coherent module\'s lid, as the case'),
    LATCH: ((.33, .31, .28), 1, .40, 'Brushed', 'the latch slider and its bridge: stamped spring steel, darker than the case and plainly metal'),
    COLLAR: ((.40, .395, .38), 1, .34, 'Brushed', 'the coherent module\'s sheet collar: thin stamped steel, brighter than the slider'),
    SCREW: ((.52, .52, .51), 1, .32, 'Machined', 'flush screws'),
    SHADE: ((.012, .012, .013), .2, .7, 'Grain', 'shade in screw sockets, blind holes and the parting line, nowhere else'),
    RECESS: ((.34, .34, .335), 1, .55, 'Blast', 'the back of the latch recess and of the latch windows: metal of the case, in shade'),
    STIFF: ((.62, .62, .61), 1, .38, 'Brushed', 'the frame round the coherent DSP, stamped in one piece'),
}
GROUPS = {g: {'node': g, 'word': g} for g in ('base', 'latch', 'lid', 'flat', 'cbase', 'clid', 'cboard')}
K.setup(HD, GROUPS, LOOKS, dark=SHADE, screw_mat=SCREW)
DY = 0.0                                                                       # a group's own height over the module frame


def part(group, name):
    K.at(group, f'{group}: {name}')


def P(o, holes, w0, w1, mat, axis='y', b=.15, both=True, n=None):
    """kit_solids.plate in millimetres"""
    u = lambda L: [(p[0] * .01, (p[1] + (0 if axis == 'y' else DY)) * .01) for p in L]
    d = DY if axis == 'y' else 0
    K.plate(u(o), [u(h) for h in holes], (w0 + d) * .01, (w1 + d) * .01, mat, axis, b * .01, both, n)


def wall(o, z0, z1, mat, b=.15, holes=()):
    """a piece of both side walls: (x, y) outline, from |z| z0 to z1"""
    P(o, holes, z0, z1, mat, 'z', b); P(o, holes, -z1, -z0, mat, 'z', b)


def R(x0, x1, y0, y1, r=0, n=None):
    return K.rect(x0, x1, y0, y1, r, n)


def turned(profile, mat, x, z, n=None):
    K.lathe([(r * .01, h * .01) for r, h in profile], mat, (x * .01, DY * .01, z * .01), 'y', n or pick(16, 40))


def rounded(P_, r):
    return K.round_poly(P_, r, pick(3, 7))


# ------------------------------------------------------------------------------------------------ what the housings share
END, STOP, HALF = -53.9, -44.28, 11.29                                          # card end, forward stop, half width
SEAM = .10                                                                      # the parting line's width
ZL0, ZL1, ZL2 = (9.65, 10.15), (10.1, 10.7), (10.3, HALF)                       # a side wall in layers: inside lip, back of the latch recess, outer skin
IN = 10.9                                                                       # what lies between the skins reaches this far, under their top bevels



def curve(x0, x1, top, depth, n=None):
    """the scoop in the lid: the shape the site settled, in 96 even steps"""
    n = n or pick(96, 256)
    return [(x0 + (x1 - x0) * k / n, top - depth * max(0., 1 - (2 * k / n - 1) ** 2) ** 1.4) for k in range(n + 1)]


def cord(seam, runs):
    """what the parting line shows: a dark gasket cord. It hangs in the lid's edge, so the lower half's rim is clean metal when the module is open"""
    for a, b_ in runs:
        wall([(a, seam - SEAM + .01), (b_, seam - SEAM + .01), (b_, seam + .2), (a, seam + .2)], 10.72, 11.02, SHADE, 0)


def recess(win, y0, y1, z=10.27):
    """the back of the recess behind the slider's tongue, laid on the wall that closes it: the case's metal in shade"""
    wall([(win[0] - .08, y0), (win[1] + .08, y0), (win[1] + .08, y1), (win[0] - .08, y1)], z, 10.34, RECESS, 0)


def guard(mat):
    """over the card's contacts: a plate with four slots, two long ones and two that open out at the corners"""
    s = [K.rect(-52.15, -44.75, c - 1.5, c + 1.5, 1.5, pick(5, 10)) for c in (-3.27, 3.27)]
    a = rounded([(-52.15, 6.35), (-47.6, 6.35), (-45.9, 7.55), (-44.75, 7.55), (-44.75, 9.5), (-52.15, 9.5)], [1.3, .7, .7, .25, .35, 1.3])
    P(R(END, -42.6, -11.0, 11.0, .3), s + [a, [(x, -z) for x, z in a]], 8.2, 9.35, mat, 'y', .15)


def finned(sh, seam, mat, xa, xb, win, field, xs, front=62.1, mouth=((-9.9, 9.9, 2.95),), thin=None):
    """the finned lid. sh: how far the front is drawn back; seam: height of its lower edge; xa, xb: the latch recess; field: the label's;
    mouth: what closes the case over the card, [z0, z1, down to]; thin: from this x on the channel floor is a skin, over tall parts"""
    X = lambda v: v + sh
    top = 13.0
    c = curve(X(27.6), X(40.1), top, 3.6)
    part(CTX, 'lid guard'); guard(mat)
    part(CTX, 'lid walls')                                                      # each outer wall is one piece from end to end: no joint shows on it
    wall([(END, 8.2), (STOP, 8.2), (STOP, seam), (win[0], seam), (win[0], win[3]), (xa, win[3]), (xa, 8.2), (xb, 8.2), (xb, seam), (front, seam), (front, top)]
         + c[::-1] + [(-44.3, top), (END, 11.0)], *ZL2, mat, .25)
    wall([(END, 8.2), (X(27.4), 8.2), (X(27.4), top), (-44.3, top), (END, 11.0)], 9.65, IN, mat, .25)
    low = [(x, y - .95) for x, y in c[::len(c) // 24]]
    wall([(STOP, seam), (win[0], seam), (win[0], win[3]), (win[1], win[3]), (win[1], seam), (front - 1.1, seam), (front - 1.1, 12.0), (X(41.5), 12.0)] + low[::-1]
         + [(X(26.6), 12.0), (X(26.6), 8.7), (STOP, 8.7)], *ZL1, mat, .1)
    wall([(STOP, seam - .55), (front - 1.1, seam - .55), (front - 1.1, 8.3), (STOP, 8.3)], *ZL0, mat, .1)
    recess(win, seam + .02, win[3] + .1, 10.12)
    part(CTX, 'lid seam')
    cord(seam, ((STOP + .3, win[0] - .15), (xb + .15, front - .35)))
    part(CTX, 'lid floor')
    P(R(-44.1, thin + .5 if thin else X(28.0), -9.9, 9.9), [], 6.3, 9.2, mat, 'y', .1)
    if thin:
        P(R(thin, X(28.0), -9.9, 9.9), [], 8.68, 9.2, mat, 'y', .05)
    for z0, z1, y in mouth:
        P(R(-44.1, -43.1, z0, z1), [], y, 6.6, mat, 'y', .12)
    part(CTX, 'lid fins')
    for z in (-7.25, -4.35, -1.45, 1.45, 4.35, 7.25):
        P([(-43.2, 9.0), (X(27.0), 9.0), (X(27.0), top), (-41.9, top), (-43.2, 11.8)], [], z - .5, z + .5, mat, 'z', .12)
    part(CTX, 'lid vent row')                                                   # a bar across the fins' ends, a slot over each of the seven channels
    P(R(X(22.7), X(27.2), -9.9, 9.9), [K.rect(X(23.75), X(26.15), q - .92, q + .92, .28) for q in (-8.68, -5.8, -2.9, 0, 2.9, 5.8, 8.68)], 11.7, top, mat, 'y', .12)
    part(CTX, 'lid nose')
    under = [(x, y - .75) for x, y in c[::-(len(c) // 24)] if y < 12.6]
    P([(front - .35, 12.0), (front - .35, top - .14), (X(41.0), top - .14), (X(40.95), top)] + c[::-1] + [(X(26.6), top), (X(26.6), 11.5)] + sorted(under), [], -IN, IN, mat, 'z', 0)
    part(CTX, 'lid label field')
    P(R(X(40.55), front, -IN, IN), [field] + [K.disc(x, z, .98, pick(18, 40)) for x, z in xs], 11.95, top, mat, 'y', .25)
    for x, z in xs:
        flush(x, z, top - .03, .82)


def flush(x, z, y, r, up=1):
    """a flush screw with a hexagon socket, its head at y"""
    lo, hi = sorted((y - .5 * up, y)); h = [(x + r * .5 * math.cos(math.pi / 3 * k), z + r * .5 * math.sin(math.pi / 3 * k)) for k in range(6)]
    P(K.disc(x, z, r, pick(18, 40)), [h], lo, hi, SCREW, 'y', .1, n=pick(1, 3))
    P(K.disc(x, z, r * .7, 10), [], *sorted((y - .38 * up, y - .3 * up)), SHADE, 'y', 0)


def base(mat, y0, top, xa, xb, win, front, floor, ledge, xc):
    """the lower half: y0 its underside, top its parting line, floor the height of its floor, ledge that of what the card rests on,
    xc to xb: where a sheet wraps under it"""
    part(CTX, 'base floor')
    dimple = [K.disc(END + 2.6, z, .75, pick(12, 32)) for z in (-5.6, 5.6)]
    sled = lambda x, hw: rounded([(x, -hw), (x, hw), (STOP, hw), (STOP, 8.12), (END, 8.12), (END, -8.12), (STOP, -8.12), (STOP, -hw)], [0, 0, 0, .35, .7, .7, .35, 0])
    P(sled(front - .35, 10.62), dimple, y0 + .42, floor, mat, 'y', .12)
    sc = [K.disc(x, z, 1.32, pick(16, 40)) for x, z in SCREWS[CTX]]
    P(sled(xc, IN), dimple + sc + NOTCH[CTX], y0, y0 + .56, mat, 'y', .28)
    P(R(xb, front, -IN, IN), [], y0, y0 + .56, mat, 'y', .28)
    for x, z in SCREWS[CTX]:
        flush(x, z, y0 + .05, 1.18, -1)
    part(CTX, 'base walls')
    under = [(xc, y0), (xc, .82), (xa, .82)] if xc > xa + 1 else [(xa, y0)]     # below a slider the skin runs on to the sheet under the nose
    wall([(STOP, y0)] + under + [(xa, win[2]), (win[0], win[2]), (win[0], top), (STOP, top)], *ZL2, mat, .25)
    wall([(xb, y0), (front, y0), (front, top), (xb, top)], *ZL2, mat, .25)
    r = y0 + .45
    wall([(STOP, r), (front - 1.0, r), (front - 1.0, top), (win[1], top), (win[1], win[2]), (win[0], win[2]), (win[0], top), (STOP, top)], 10.26, 10.7, mat, .1)
    part(CTX, 'base recess')
    wall([(STOP, y0 + .45), (front - 1.0, y0 + .45), (front - 1.0, top), (STOP, top)], 10.2, 10.31, mat, .05)   # whole from end to end: no opening shows inside
    recess(win, win[2] - .1, top - .02)
    part(CTX, 'base inside')
    lip = 8.9 if ledge > 1.2 else 8.7
    P(R(STOP + .05, front - 1.05, -10.3, 10.3), [K.rect(-42.6, front - 3.4, -lip, lip, 2.4, pick(5, 12))], floor - .1, ledge, mat, 'y', .3)
    for x, z in EJECT[CTX]:                                                      # witness marks of the die's ejector pins: a soft raised rim, a tenth of a millimetre, round a flat
        turned([(1.4, floor - .2), (1.4, floor - .01), (1.2, floor + .1), (1.0, floor + .05), (0, floor + .05)], mat, x, z, pick(28, 64))
    for x0, x1, z0, z1 in RIBS[CTX]:
        P(K.rect(x0, x1, z0, z1, .45, pick(3, 6)), [], floor - .1, ledge - .14, mat, 'y', .22, False)


# ------------------------------------------------------------------------------------------------ level 6
SCREWS = {'base': [(-35.4, z) for z in (-9.0, 9.0)] + [(35.6, z) for z in (-9.0, 9.0)], 'cbase': [(-41.8, z) for z in (-9.0, 9.0)]}
NOTCH = {'base': [K.rect(3.0, 5.6, s * 8.95 - .28, s * 8.95 + .28, .25) for s in (-1, 1)] + [K.disc(-11.5, z, .75, 14) for z in (-5.6, 5.6)], 'cbase': []}
EJECT = {'base': [(x, z) for x in (-36, -4, 22) for z in (-6.6, 6.6)] + [(48.5, 0)], 'cbase': [(x, z) for x in (-14, 12.5, 29.5) for z in (-5.2, 5.2)] + [(39.2, 0)]}
RIBS = {'base': [(-20.5, -19.5, -8.95, 8.95), (9.5, 10.5, -8.95, 8.95), (37.0, 38.0, -8.95, 8.95)],
        'cbase': [(-20.6, -19.6, -8.75, 8.75), (4.4, 5.4, -8.75, 8.75), (22.4, 23.4, -8.75, 8.75), (33.8, 34.8, -8.75, 8.75)]}
WIN6, XA6, XB6 = (-4.5, 1.25, 2.6, 6.5), 1.25, 58.5
BASE_TOP = 5.45

CTX = 'base'
base(SHELL, 0.0, BASE_TOP, XA6, XB6, WIN6, 62.1, 1.0, 1.68, 51.3)
part('base', 'base posts')
for x, z in ((-40, -8.5), (-40, 8.5), (33, -8.5), (33, 8.5)):
    turned([(1.05, .9), (1.05, 1.45), (.88, 1.68), (0, 1.68)], SHELL, x, z)
part('base', 'base sled')
wall([(-46.6, .9), (-43.6, .9), (-43.6, 1.62), (-45.1, 1.62)], 6.9, 7.9, SHELL, .1)
P(R(59.6, 61.1, -10.3, 10.3, .2), [], .9, 1.28, SHELL, 'y', .12)
P(R(-44.1, -43.1, -10.3, 10.3), [], .9, 1.62, SHELL, 'y', .08)

CTX = 'latch'
part('latch', 'latch slider')
hook = K.rect(33.1, 37.3, 4.5, 6.8, .35)
S = [(1.6, .95), (51.6, .95), (51.6, .03), (58.1, .03), (58.1, 8.05), (1.6, 8.05), (1.6, 6.35), (2.35, 6.35), (2.35, 5.75), (-3.3, 5.75), (-3.3, 3.35), (2.35, 3.35), (2.35, 2.75), (1.6, 2.75)]
wall(rounded(S, [.35, 0, 0, .3, .5, .45, .15, .12, .12, .45, .45, .12, .12, .15]), 10.74, 11.25, LATCH, .12, [hook])
wall(R(32.6, 37.8, 4.1, 7.2), 10.66, 10.76, RECESS, 0)
wall(rounded([(33.0, 5.25), (35.3, 5.25), (35.3, 4.75), (36.1, 4.75), (36.1, 6.55), (35.3, 6.55), (35.3, 6.05), (33.0, 6.05)], .1), 10.72, 11.15, LATCH, .08)   # the sprung hook in its window
wall([(-3.3, 3.75), (-2.75, 3.75), (-2.75, 5.35), (-3.3, 5.35)], 10.3, 10.95, LATCH, .1)                                                                    # the tongue's lip, turned in
part('latch', 'latch bridge')
win = [rounded([(53.2, s * 4.4), (55.7, s * 4.4), (55.7, s * 6.6), (53.2, s * 6.6)], .3) for s in (-1, 1)]
P(R(51.62, 58.1, -11.05, 11.05), win, .03, .46, LATCH, 'y', .1)
part('latch', 'latch arms')                                                       # behind the nose's rim each side turns in to meet the pull tab
wall([(57.2, 2.5), (60.2, 2.5), (60.2, 3.6), (57.2, 3.6)], 9.3, 10.85, LATCH, .12)

CTX = 'lid'
finned(0, BASE_TOP + SEAM, SHELL, XA6, XB6, WIN6, K.rect(41.8, 60.4, -9.7, 9.7, .9, pick(4, 9)), [])
part('lid', 'lid pedestal')
P(R(-39.3, -27.7, -5.8, 5.8, .8), [], 5.08, 6.5, SHELL, 'y', .2)

# the flat lid of the NIC side: authored at its own length, 107.8 mm; its stop stands 5.7 mm nearer the card end
CTX = 'flat'
NF, FS = 53.9, -49.98
b0 = BASE_TOP + SEAM
part('flat', 'flat lid roof')
ramp = [(30.9, 9.38), (31.0, 9.5), (31.8, 9.5)] + rounded([(31.8, 9.5), (34.1, 10.5), (39.8, 10.5), (41.0, 12.77), (53.9, 12.77)], [0, .8, .5, .6, 0])[1:]
P([(-48.6, 8.2), (30.0, 8.2), (36.0, 8.9), (41.0, 9.3), (42.6, 11.75), (NF - .35, 11.75), (NF - .35, 12.77)] + ramp[-2::-1] + [(-48.6, 9.38)], [], -IN, IN, SHELL, 'z', 0)
P(R(40.8, NF, -IN, IN), [], 11.8, 12.77, SHELL, 'y', .25)
d2 = [K.disc(END + 2.41, z, .75, pick(12, 32)) for z in (-5.6, 5.6)]
P(R(END, -47.9, -IN, IN), d2, 8.2, 9.25, SHELL, 'y', .2)
P(R(END, 31.7, -IN, IN), [K.rect(13.0, 31.0, -9.6, 9.6, .9, pick(4, 9))] + d2, 8.9, 9.5, SHELL, 'y', .25)
part('flat', 'flat lid walls')
nx = lambda v: v - 8.2 if v > 50 else v
nb = nx(XB6)
wall([(END, 8.2), (FS, 8.2), (FS, b0), (WIN6[0], b0), (WIN6[0], WIN6[3]), (XA6, WIN6[3]), (XA6, 8.2), (nb, 8.2), (nb, b0), (NF, b0)] + ramp[:1:-1] + [(END, 9.5)], *ZL2, SHELL, .25)
wall([(FS, b0), (WIN6[0], b0), (WIN6[0], WIN6[3]), (WIN6[1], WIN6[3]), (WIN6[1], b0), (NF - 1.1, b0), (NF - 1.1, 11.9), (42.6, 11.9), (41.0, 9.0), (36.0, 8.6), (FS, 8.6)], *ZL1, SHELL, .1)
wall([(FS, b0 - .55), (NF - 1.1, b0 - .55), (NF - 1.1, 11.9), (42.6, 11.9), (41.0, 9.0), (36.0, 8.6), (FS, 8.6)], *ZL0, SHELL, .1)
recess(WIN6, b0 + .02, WIN6[3] + .1, 10.12)
cord(b0, ((FS + .3, WIN6[0] - .15), (nb + .15, NF - .35)))
P(R(FS + .15, FS + 1.15, -9.9, 9.9), [], 2.95, 8.5, SHELL, 'y', .12)
P(R(-39.3, -27.7, -5.8, 5.8, .8), [], 5.08, 8.4, SHELL, 'y', .2)

# ------------------------------------------------------------------------------------------------ level 8
# The coherent case stands 0.5 mm lower in its own file than the module's frame, its lid (opened) 31.2 mm higher.
SH, WINC, XAC, XBC, CF = -15.6, (.4, 6.1, 2.6, 6.5), 6.1, 43.9, 46.5
CTX, DY = 'cbase', -.5
base(CASE, -.1, 6.25, XAC, XBC, WINC, CF, .5, 1.05, XAC)
part('cbase', 'case pedestal')
P(R(-39.6, -24.4, -7.4, 7.4, 1.0), [], .4, .92, CASE, 'y', .3)
P(R(-37.4, -26.6, -5.4, 5.4, .7), [], .8, 1.05, CASE, 'y', .1)
P(R(-44.1, -43.1, -10.3, 10.3), [], .4, 1.0, CASE, 'y', .08)
wall([(-46.6, .4), (-43.6, .4), (-43.6, 1.04), (-45.1, 1.04)], 6.9, 7.9, CASE, .1)
part('cbase', 'case bosses')
for x in (-40.9, -14.0, 13.0, 40.0):
    for z in (-8.35, 8.35):
        turned([(1.35, .4), (1.35, .82), (1.15, 1.04), (.52, 1.04), (.52, .7), (0, .7)], CASE, x, z)
        P(K.disc(x, z, .56, 12), [], .7, .78, SHADE, 'y', 0)
part('cbase', 'case front')
P(R(44.3, 45.6, -10.3, 10.3, .2), [], .35, .98, CASE, 'y', .12)
part('cbase', 'collar sleeve')
tongue = [(6.5, 6.35), (7.25, 6.35), (7.25, 5.75), (1.6, 5.75), (1.6, 3.35), (7.25, 3.35), (7.25, 2.75), (6.5, 2.75)]
wall(rounded([(6.5, -.07), (34.2, -.07), (34.2, 8.05), (10.2, 8.05), (9.2, 7.3), (6.5, 7.3)] + tongue, [0, 0, .25, .4, .4, .4, .15, .12, .12, .45, .45, .12, .12, .15]), 10.74, 11.12, COLLAR, .1)
P(R(6.52, 34.2, -11.0, 11.0), [], -.03, .4, COLLAR, 'y', .1)
wall([(1.6, 3.75), (2.15, 3.75), (2.15, 5.35), (1.6, 5.35)], 10.3, 10.95, COLLAR, .1)
part('cbase', 'collar band')                                                     # the front strip laps the sleeve and stands a sheet higher: the step
cut = rounded([(36.6, 2.7), (41.2, 2.7), (41.2, 6.3), (36.6, 6.3)], .5)
wall(rounded([(33.4, -.09), (43.6, -.09), (43.6, 8.08), (33.4, 8.08)], [0, 0, .5, .3]), 10.9, 11.28, COLLAR, .12, [cut])
wall(R(36.2, 41.6, 2.3, 6.7), 10.86, 10.93, RECESS, 0)
wall(rounded([(36.5, 3.95), (39.2, 3.95), (39.2, 3.3), (40.1, 3.3), (40.1, 5.7), (39.2, 5.7), (39.2, 5.05), (36.5, 5.05)], .12), 10.82, 11.2, COLLAR, .08)
bw = [rounded([(36.6, s * 2.6), (41.2, s * 2.6), (41.2, s * 6.2), (36.6, s * 6.2)], .5) for s in (-1, 1)]
P(R(33.4, 43.6, -11.05, 11.05), bw, -.09, .3, COLLAR, 'y', .12)

CTX, DY = 'clid', 31.2
finned(SH, 6.35, LID, XAC, XBC, WINC, K.rect(27.8, 43.2, -10.2, 10.2, .6, pick(4, 9)), [(44.85, -9.3), (44.85, 9.3)], front=CF,
       mouth=((-9.9, 9.9, 4.9), (-9.9, -4.2, 2.95), (4.2, 9.9, 2.95)), thin=4.6)
part('clid', 'lid pedestal')
P(R(-39.3, -24.7, -7.3, 7.3, .8), [], 3.85, 6.5, LID, 'y', .2)
part('clid', 'lid tab lug')                                                      # the inner wall comes down round the bracket that holds the pull tab
wall(rounded([(41.0, 6.6), (42.4, 4.3), (45.35, 4.3), (45.35, 6.6)], [0, .7, .5, 0]), 9.35, 10.36, LID, .2)

CTX, DY = 'cboard', 0
part('cboard', 'DSP stiffener')
P(K.rect(-39.35, -24.65, -7.35, 7.35, .9, pick(4, 9)), [K.rect(-38.15, -25.85, -6.15, 6.15, .7, pick(4, 9))], 14.5, 14.98, STIFF, 'y', .14)

# ------------------------------------------------------------------------------------------------ checks and files
where = lambda Q: ' '.join(f'{c}[{a * 100:.2f},{b * 100:.2f}]' for c, a, b in zip('xyz', Q.reshape(-1, 3).min(0), Q.reshape(-1, 3).max(0)))
S_ = K.SOLIDS
for sets in (('base', 'latch', 'lid'), ('base', 'latch'), ('cbase',), ('clid',), ('flat',), ('cboard',)):   # as they stand together closed, and alone
    K.SOLIDS = [q for q in S_ if q[0] in sets]
    for area, (a, b, n) in K.shared_faces():
        A, B = K.SOLIDS[a], K.SOLIDS[b]
        K.FAIL.append(f'shared face {area * 1e4:.1f} mm2 facing {n}: {A[1]} / {A[2]} {where(A[3])} and {B[1]} / {B[2]} {where(B[3])}')
    for word, q, n in K.floating([(sets[0], sets)]):
        K.FAIL.append(f'floating in {word} ({n} solids): {q[1]} / {q[2]} {where(q[3])}')
K.SOLIDS = S_
bpy.ops.wm.read_factory_settings(use_empty=True)
mats, files, meshes = {}, [], {}
for g in GROUPS:
    objs = []
    for (gg, m), (Q, N) in sorted(K.STORE.items()):
        if gg != g:
            continue
        mats.setdefault(m, None) or mats.__setitem__(m, K.material(m))
        Q, N = K.np.concatenate(Q), K.np.concatenate(N)
        o = bpy.data.objects.new(m, K.mesh(m, Q, N, mats[m])); bpy.context.collection.objects.link(o); objs.append(o)
        meshes[f'{g} / {m}'] = len(Q)
    for o in bpy.data.objects:
        o.select_set(o in objs)
    for o in objs:
        o.name = '#'
    for o in objs:
        o.name = o.data.materials[0].name; o.data.name = o.name
    path = out / f'housing-{g}-{detail}.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_format='GLB', export_apply=False, export_yup=True, export_extras=False, export_normals=True,
                              export_texcoords=HD, export_animations=False, export_cameras=False, export_lights=False)
    for o in objs:
        o.name = f'{g} {o.name}'
    files.append({'file': path.name, 'group': g, 'bytes': path.stat().st_size, 'triangles': sum(v for k, v in meshes.items() if k.startswith(g + ' /'))})
r = lambda v: [round(float(q) * 100, 2) for q in v]
doc = {'kit': 'module-housing', 'detail': detail, 'frame': 'metres, +Y up; base, latch, lid, flat in the frame of public/models/osfp-module-runtime.glb (at rest, closed); cbase, clid (lifted), cboard in that of coherent-hardware.glb',
       'files': files, 'triangles': sum(f['triangles'] for f in files), 'meshes': meshes,
       'looks': {k: {'base_color_linear': list(c), 'metallic': m, 'roughness': q, 'finish': f, 'what': w} for k, (c, m, q, f, w) in LOOKS.items()},
       'parts_mm': [{'name': k, 'group': p['group'], 'triangles': p['triangles'], 'materials': sorted(p['materials']), 'lo': r(p['lo']), 'hi': r(p['hi'])} for k, p in K.PARTS.items()], 'failures': K.FAIL}
(out / f'kit-{detail}.json').write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8')
for f in K.FAIL:
    print('HOUSING_FAIL', f)
print('HOUSING', detail, doc['triangles'], {f['group']: f['triangles'] for f in files}, sum(f['bytes'] for f in files))
if K.FAIL:
    raise SystemExit(1)
print('HOUSING_DONE')
