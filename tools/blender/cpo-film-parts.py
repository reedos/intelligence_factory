# The ring design's package parts carried from the Unreal film build (12/10/2026; drawn there 12/05/2026 in
# Tools/blender_hd/cpo_film_hd.py). Run by build-cpo.py in its own globals, just before it bakes and batches.
#
#   capacitors    decoupling capacitors on the chip's substrate beside the die and in groups on the package substrate.
#   underfill     a concave fillet climbing the die's side, in place of four bars.
#   ribbon ends   each engine's two ribbons end in one 16-fiber MT-style ferrule with a boot and two guide pins
#                 (a fiber pigtail as such engines ship with), in place of a cut end. Representative size: 4.6 mm wide
#                 for the engines' 5 mm pitch (a real MT ferrule is 6.4 mm).
#   laser modules the five OSFP-size external laser sources as a two-part die-cast shell with a finned top, screws,
#                 a spring-finger band at the panel, a nose with a label and a pull tab, in place of a box with two
#                 ribs. Size, place, laser exit and bezel unchanged.
#
# Not carried: the film build's raised land under the chip's substrate and the interposers, with the copper lanes on
# its top. Here the lanes stay on the package substrate and the parts over them stay see-through (the data paths ride
# those lanes). All representative: NVIDIA publishes no section of the package.
#
# Everything here belongs to the ring design only, so the package-substrate parts go in CPO_RING_PACKAGE (CPO_PACKAGE
# is shared with the Broadcom-style view).

capBody = material('MLCC capacitor body', (.36, .27, .19), 0, .55)
capEnd = material('MLCC capacitor termination', (.74, .74, .72), 1, .4)
filmSteel, filmDark, filmNickel = edge, dark, nickel


def _fscrew(x, y, z, role, r=.08):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=r * CM, depth=.025 * CM, location=world((x, y, z)))
    o = bpy.context.object; o.name = 'Film fastener'; o.parent = groups[role]; o.data.materials.append(filmSteel)
    for k in range(3):
        box('Film fastener drive', (x, y + .0128, z), (r * 1.15, .004, r * .2), filmDark, role, 0, k * math.pi / 3)


# the plus the six subassemblies cover (the film build's land): the package-substrate capacitors sit beside it
SOCKET_M = .14
_reach = {s: max(r for sd, t0, r in LAYOUT['subassemblies'] if sd == s) + OSA['D'] / 2 + SOCKET_M for s in range(4)}
_span = {s: max(abs(t0) for sd, t0, r in LAYOUT['subassemblies'] if sd == s) + (OSA['L'] - .04) / 2 for s in range(4)}
LX, LZ = max(_reach[0], _reach[2]) + .1, max(_reach[1], _reach[3]) + .1          # how far the land reaches along x, z
WX, WZ = max(_span[1], _span[3]) + .1, max(_span[0], _span[2]) + .1              # half widths of the two bars

# ---- capacitors ----
def _cap(x, y0, z, length, width, height, along_x, role):
    """A chip capacitor standing on y0: a ceramic body between two plated ends."""
    d = lambda l, w, h: (l, h, w) if along_x else (w, h, l)
    box('Capacitor body', (x, y0 + height / 2, z), d(length * .56, width * .94, height * .94), capBody, role, 0)
    for s in (-1, 1):
        off = s * length * .39
        p = (x + off, y0 + height / 2, z) if along_x else (x, y0 + height / 2, z + off)
        box('Capacitor end', p, d(length * .22, width, height), capEnd, role, 0)


_caps = 0
SUB_TOP = 1.50
DX, DZ = DIES['ring']
# beside the die's long edges (0402: 1.0 x 0.5 mm) and its short edges (0201: 0.6 x 0.3 mm)
for sz in (-1, 1):
    z = sz * (DZ + .07 + (SUBZ - DZ - .07) * .55)
    for k in range(15):
        _cap(-1.12 + k * .16, SUB_TOP, z, .1, .05, .05, True, 'CPO_RING_PACKAGE'); _caps += 1
for sx in (-1, 1):
    x = sx * (DX + .07 + (SUBX - DX - .07) * .55)
    for k in range(13):
        _cap(x, SUB_TOP, -.72 + k * .12, .06, .03, .03, True, 'CPO_RING_PACKAGE'); _caps += 1
# on the package substrate: a group in each open corner beside the land, and a row along each bar's end
PKG_TOP = 1.04
for sx in (-1, 1):
    for sz in (-1, 1):
        for i in range(5):
            for j in range(4):
                _cap(sx * (WX + .42 + i * .19), PKG_TOP, sz * (WZ + .38 + j * .3), .1, .05, .05, False, 'CPO_RING_PACKAGE'); _caps += 1
        for i in range(3):
            _cap(sx * (WX + .5 + i * .34), PKG_TOP, sz * (WZ + 1.75), .2, .125, .11, True, 'CPO_RING_PACKAGE'); _caps += 1
print('IFX_CPO_PARTS capacitors', _caps)

# ---- the underfill round the die: a concave fillet climbing its side  ----
def _fillet(hx, hz, y_lo, y_hi, reach, mat, role, arc=5):
    rings = [(-.004, y_hi), (reach * .2, y_lo + (y_hi - y_lo) * .42), (reach * .52, y_lo + (y_hi - y_lo) * .13), (reach, y_lo), (reach, y_lo - .004)]
    verts, faces = [], []
    for off, y in rings:
        for k, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for s in range(arc):
                a = math.pi / 2 * (k + s / (arc - 1))
                verts.append(world((sx * hx + max(off, 0) * math.cos(a) + (off if off < 0 else 0) * sx, y, sz * hz + max(off, 0) * math.sin(a) + (off if off < 0 else 0) * sz)))
    n = 4 * arc
    for r in range(len(rings) - 1):
        for k in range(n):
            faces.append((r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k))
    mesh = bpy.data.meshes.new('Underfill fillet'); mesh.from_pydata(verts, [], faces); mesh.update()
    for p in mesh.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new('Underfill fillet', mesh); S.collection.objects.link(o); o.parent = groups[role]; mesh.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')


_fillet(DX, DZ, SUB_TOP, 1.612, .075, underfill, 'CPO_RING_PACKAGE')

# ---- the ribbon ends: one 16-fiber ferrule an engine ----
FERR_R0, FERR_Y = 7.36, 2.35             # the ribbons run level at 2.35 from 6.8 to their end at 7.6
for e in LAYOUT['engines']:
    out, tan, angle, t = e['out'], e['tan'], e['rot'], e['t']
    def rp(r, tt, y): return (out[0] * r + tan[0] * (t + tt), y, out[1] * r + tan[1] * (t + tt))
    # box(): d = (along local x, y, along local z); the engines' rot turns local x onto `out`
    # the boot tapers from the two ribbons up to the ferrule's flange
    for q, (r, h, w) in enumerate(((6.99, .034, .405), (7.07, .052, .41), (7.15, .074, .418), (7.23, .1, .428), (7.31, .13, .44))):
        box('Connector strain relief boot', rp(r, 0, FERR_Y), (.085, h, w), boot, 'CPO_INTERFACES', 0, angle)
    box('Ribbon ferrule flange', rp(FERR_R0 + .05, 0, FERR_Y), (.1, .25, .47), black, 'CPO_INTERFACES', .02, angle)
    box('Ribbon ferrule', rp(FERR_R0 + .38, 0, FERR_Y), (.56, .2, .44), black, 'CPO_INTERFACES', .02, angle)
    # the epoxy window, let into the top
    for dr, dt, d in ((0, -.1, (.19, .012, .012)), (0, .1, (.19, .012, .012)), (-.089, 0, (.012, .012, .19)), (.089, 0, (.012, .012, .19))):
        box('Ribbon ferrule window rim', rp(FERR_R0 + .3 + dr, dt, FERR_Y + .102), d, black, 'CPO_INTERFACES', .003, angle)
    box('Ribbon ferrule window', rp(FERR_R0 + .3, 0, FERR_Y + .1005), (.166, .003, .188), filmDark, 'CPO_INTERFACES', 0, angle)
    box('Ribbon ferrule fiber row', rp(FERR_R0 + .661, 0, FERR_Y), (.004, .012, .376), glass, 'CPO_INTERFACES', 0, angle)
    for s in (-1, 1):
        segment('Ribbon ferrule guide pin', rp(FERR_R0 + .5, s * .195, FERR_Y), rp(FERR_R0 + .76, s * .195, FERR_Y), .0275, filmSteel, 'CPO_INTERFACES', 8)
print('IFX_CPO_PARTS ferrules', len(LAYOUT['engines']))

# ---- the external laser sources ----
SEAM_Y = EY + .1                          # the shell's parting line
TOP_Y = EY + EH / 2
FIN0, FIN1, FIN_H = X0 + 1.25, PANEL - .32, .24
NFIN = 15
for z in RP['elsZ']:
    box('External laser case', (X0 + LEN / 2, (EY - EH / 2 + SEAM_Y) / 2, z), (LEN, SEAM_Y - (EY - EH / 2), EW), elsBody, 'CPO_ELS', .06)
    box('External laser case', (X0 + LEN / 2, (SEAM_Y + TOP_Y) / 2 + .004, z), (LEN - .02, TOP_Y - SEAM_Y - .008, EW - .02), elsBody, 'CPO_ELS', .05)
    box('Laser module seam', (X0 + LEN / 2, SEAM_Y, z), (LEN - .06, .014, EW - .012), filmDark, 'CPO_ELS', 0)
    # the finned top, from clear of the package's fiber connectors to just inside the panel
    box('Laser heat-sink base', ((FIN0 + FIN1) / 2, TOP_Y + .02, z), (FIN1 - FIN0 + .12, .04, EW - .2), elsFin, 'CPO_ELS', .012)
    for k in range(NFIN):
        dz = -(EW - .34) / 2 + k * (EW - .34) / (NFIN - 1)
        box('Laser heat-sink fin', ((FIN0 + FIN1) / 2, TOP_Y + .04 + FIN_H / 2, z + dz), (FIN1 - FIN0, FIN_H, .052), elsFin, 'CPO_ELS', 0)
    # four screws on the flat rear deck, and the spring-finger band at the panel
    for sx_, sz_ in ((.38, -.82), (.38, .82), (1.0, -.82), (1.0, .82)):
        _fscrew(X0 + sx_, TOP_Y + .013, z + sz_, 'CPO_ELS', .055)
    for k in range(13):
        box('Laser module spring finger', (PANEL - .2, TOP_Y + .012, z - .93 + k * .155), (.16, .016, .1), filmNickel, 'CPO_ELS', 0)
    for s in (-1, 1):
        for k in range(4):
            box('Laser module spring finger', (PANEL - .2, EY - .3 + k * .2, z + s * (EW / 2 + .006)), (.16, .12, .014), filmNickel, 'CPO_ELS', 0)
    # the nose outside the panel: a printed label on top, the release and the pull tab
    box('Laser module label', (X0 + LEN - .36, TOP_Y + .0035, z), (.56, .005, 1.7), silk, 'CPO_ELS', 0)
    box('Laser module release', (X0 + LEN + .03, EY - .2, z), (.06, .22, EW - .5), filmDark, 'CPO_ELS', .01)
    for sz_ in (-.95, .95):
        _fscrew(X0 + LEN - .36, TOP_Y + .013, z + sz_, 'CPO_ELS', .045)
    box('Laser module nose groove', (X0 + LEN - .7, TOP_Y - .001, z), (.02, .012, EW - .16), filmDark, 'CPO_ELS', 0)
    for s_ in (-1, 1):   # the latch arms the pull tab draws back, in a slot down each side of the nose
        box('Laser module latch slot', (X0 + LEN - .28, EY - .2, z + s_ * (EW / 2 + .001)), (.5, .1, .006), filmDark, 'CPO_ELS', 0)
        box('Laser module latch arm', (X0 + LEN - .2, EY - .2, z + s_ * (EW / 2 + .012)), (.42, .06, .022), black, 'CPO_ELS', .008)
    for dz in (-.66, .66):
        box('Laser pull tab', (X0 + LEN + .5, EY - .2, z + dz), (1.0, .045, .15), black, 'CPO_ELS', .018)
    box('Laser pull tab', (X0 + LEN + 1.13, EY - .2, z), (.34, .085, 1.47), black, 'CPO_ELS', .035)
    for k in range(3):
        box('Laser pull tab grip', (X0 + LEN + 1.05 + k * .08, EY - .152, z), (.028, .016, 1.1), black, 'CPO_ELS', 0)
    # the host connector under the inner end and the receptacle frame round the laser exit, as the website's
    box('Laser module connector', (X0 + .9, EY - EH / 2 - .12, z), (1.2, .24, EW - .5), black, 'CPO_ELS', .02)
    for dy in (-.13, .13): box('Laser receptacle', (X0 - .08, EY + dy, z), (.16, .05, .62), black, 'CPO_ELS', .008)
    for dz in (-.29, .29): box('Laser receptacle', (X0 - .08, EY, z + dz), (.16, .21, .04), black, 'CPO_ELS', .008)
    box('Laser aperture', (X0 - .06, EY, z), (.04, .18, .5), fiberCw, 'CPO_ELS', .004)
print('IFX_CPO_PARTS laser modules', len(RP['elsZ']), 'fins', NFIN)
