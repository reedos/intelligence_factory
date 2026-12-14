# The ring design's package parts carried from the Unreal film build (12/10/2026; drawn there 12/05/2026 in
# Tools/blender_hd/cpo_film_hd.py). Run by build-cpo.py in its own globals, just before it bakes and batches.
#
#   capacitors    decoupling capacitors on the chip's substrate beside the die and in groups on the package substrate.
#   underfill     a concave fillet climbing the die's side, in place of four bars.
#   cable ends    (12/13/2026, Reed: "tons of light engines ... effectively routing to nothing") each engine's fiber
#                 cable ends behind the front panel in a breakout and two short legs, each with a plug in one of the
#                 engine's two MPO ports. Until then the two ribbons ended beside the package in a loose 16-fiber
#                 ferrule, under a caption that the ports were outside the diagram.
#   front panel   (12/13/2026) the panel as NVIDIA's faceplate has it (Hot Chips 2025 slide 18): the laser modules in
#                 a row along the top, the MPO ports under them, a twin adapter per engine, 18 in two rows of nine
#                 (36 of the switch's 144 ports). The motherboard runs on to the panel; over it the modules lie on a
#                 deck on posts (the modules and the panel hung in the air beside the board until then), each with a
#                 board-to-deck riser under its inner end for its power; the cables run under the deck. The first
#                 drawing that day had the ports over the modules and the cables draped across them (Reed: "That
#                 looks even worse").
#   cable clamps  (12/13/2026) a clamp bar on a post at the board's edge carries each flank's flat bundle, as the bars
#                 across the cable bundles in Broadcom's system photo (Hot Chips 2024 slide 12). Representative.
#   laser modules the five OSFP-size external laser sources as a two-part die-cast shell with a finned top, screws,
#                 a spring-finger band at the panel, a nose with a label and a pull tab, in place of a box with two
#                 ribs. Size, place and laser exit unchanged.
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

# ---- the cable ends: a breakout, two legs and two plugs an engine, in its twin MPO adapter ----
MP = RP['mpo']
ADAPTER_FRONT = MP['x'] + .2                # the adapters stand a little proud of the bezel's face
for c in RP['mpoCells']:
    y, z, ze = c['y'], c['z'], c['zEnd']      # the cell's middle, and where its cable arrives (two cables share a column)
    box('Fiber cable breakout', (MP['plug'] + .02, y, ze), (.3, .12, .13), boot, 'CPO_FIBERS', .04)
    for s_ in (-1, 1):
        zp = z + s_ * MP['port']
        tube('MPO cable leg', round_corners([[MP['plug'] + .08, y, ze], [MP['plug'] + .3, y, zp], [MP['back'] - .3, y, zp]], radius=.12, steps=4), .026, jacket, 'CPO_FIBERS', 6)
        box('Connector strain relief boot', (MP['back'] - .4, y, zp), (.2, .11, .2), boot, 'CPO_FIBERS', .03)
        box('MPO plug', (MP['back'] - .14, y, zp), (.36, .18, .44), bfc, 'CPO_FIBERS', .025)
        box('MPO port opening', (ADAPTER_FRONT + .001, y, zp), (.012, .2, .46), portMat, 'CPO_ELS', 0)
    box('MPO adapter', ((MP['back'] + ADAPTER_FRONT) / 2, y, z), (ADAPTER_FRONT - MP['back'], MP['cellH'], MP['cellW']), adapterMat, 'CPO_ELS', .03)
print('IFX_CPO_PARTS mpo cells', len(RP['mpoCells']))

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
    box('Laser module connector', (X0 + .9, EY - EH / 2 - .1, z), (1.2, .2, EW - .5), black, 'CPO_ELS', .02)
    for dy in (-.13, .13): box('Laser receptacle', (X0 - .08, EY + dy, z), (.16, .05, .62), black, 'CPO_ELS', .008)
    for dz in (-.29, .29): box('Laser receptacle', (X0 - .08, EY, z + dz), (.16, .21, .04), black, 'CPO_ELS', .008)
    box('Laser aperture', (X0 - .06, EY, z), (.04, .18, .5), fiberCw, 'CPO_ELS', .004)
print('IFX_CPO_PARTS laser modules', len(RP['elsZ']), 'fins', NFIN)

# ---- the front panel: its board, the shelf under the laser modules, and the bezel's port field ----
def front_board(x1, role, MB=13.6):
    """The motherboard, on to the front panel: the same laminate, painted with the same board art at runtime. It laps
    the motherboard's rounded edge and stands 40 um proud of it, so the two read as one board; its picture is the
    motherboard's own, mirrored at the joint, at the same scale (the motherboard's top spans 0-1 over 13.6 cm)."""
    x0 = MB / 2 - .07
    o = box('Front panel board', ((x0 + x1) / 2, 0, 0), (x1 - x0, .148, MB), pcb, role, 0, uv_top=True)
    uv = o.data.uv_layers['UVMap']
    for poly in o.data.polygons:
        if poly.index != 3: continue
        for li in poly.loop_indices:
            u, v = uv.data[li].uv
            xw = x0 + u * (x1 - x0)
            uv.data[li].uv = (min(1.0, 1 - (xw - MB / 2) / MB), v)
    return o


cageMat = material('Laser cage frame', (.34, .37, .40), .75, .5)
BOARD_TOP = .07
front_board(PANEL + .1, 'CPO_ELS')
# the laser modules' deck (side-geometry.js ELS_DECK): a shelf the board's width, a guide rail between neighbours,
# posts down to the board clear of every cable, and each module's power riser from the board
DK = RP['deck']
_x0, _x1 = DK['x']                                                # behind the laser exits, up to the bezel's inner face
_zs = RP['elsZ']; _zc = DK['half']
_xm, _len, _under = (_x0 + _x1) / 2, _x1 - _x0, EY - EH / 2       # the modules' underside
box('Laser cage shelf', (_xm, _under - DK['thick'] / 2, 0), (_len, DK['thick'], 2 * _zc), cageMat, 'CPO_ELS', .01)
_out = _zs[-1] + EW / 2 + .06
for _e in [-_out] + [(a + b) / 2 for a, b in zip(_zs, _zs[1:])] + [_out]:
    box('Laser cage guide rail', (_xm, _under + .09, _e), (_len, .18, .03), cageMat, 'CPO_ELS', 0)
_post = _under - DK['thick'] - BOARD_TOP
for _px, _pz in DK['posts']:
    box('Laser cage post', (_px, BOARD_TOP + _post / 2, _pz), (.08, _post, .08), cageMat, 'CPO_ELS', .008)
for _px, _pz in DK['risers']:
    box('Laser power riser', (_px, BOARD_TOP + _post / 2, _pz), (DK['riser'][0], _post, DK['riser'][1]), black, 'CPO_ELS', .02)
# the bezel: the laser bays along the top, under them the two rows of twin MPO adapters, a window for each
_z0, _z1 = edges[0], edges[-1]
_ch, _cw = MP['cellH'], MP['cellW']
_bay0, _bay1 = EY - EH / 2 - .03, EY + EH / 2 + .03               # a bay's opening
_ys = [BOARD_TOP - .01, MP['rows'][0] - _ch / 2, MP['rows'][0] + _ch / 2, MP['rows'][1] - _ch / 2, MP['rows'][1] + _ch / 2, _bay0, _bay1, _bay1 + .3]
for _a, _b in ((_ys[0], _ys[1]), (_ys[2], _ys[3]), (_ys[4], _ys[5]), (_ys[6], _ys[7])):
    box('Front panel bezel', (PANEL, (_a + _b) / 2, (_z0 + _z1) / 2), (.2, _b - _a, _z1 - _z0), bezel, 'CPO_ELS', .02)
_colz = [(k - (MP['cols'] - 1) / 2) * MP['pitch'] for k in range(MP['cols'])]
_ze = [_z0] + [v for z in _colz for v in (z - _cw / 2, z + _cw / 2)] + [_z1]
for _y in MP['rows']:
    for _a, _b in zip(_ze[0::2], _ze[1::2]):
        box('Front panel bezel', (PANEL, _y, (_a + _b) / 2), (.2, _ch, _b - _a), bezel, 'CPO_ELS', .02)
_be = [_z0] + [v for z in _zs for v in (z - EW / 2 - .03, z + EW / 2 + .03)] + [_z1]
for _a, _b in zip(_be[0::2], _be[1::2]):
    box('Front panel bezel', (PANEL, (_bay0 + _bay1) / 2, (_a + _b) / 2), (.2, _bay1 - _bay0, _b - _a), bezel, 'CPO_ELS', .02)
# ---- the clamp bars that carry each flank's bundle: a saddle under and a cap over the cables, on a post ----
_ly, _cr = RP['laneY'], RP['cableR']
for _cx, _s, _r0, _r1 in RP['clamps']:
    _zi, _zp = _r0 - _cr - .05, DK['half'] - .045                 # the bar's inner end; its post at the board's edge
    for _y, _t in ((_ly - _cr - .02, .04), (_ly + _cr + .02, .04)):
        box('Fiber cable clamp', (_cx, _y, _s * (_zi + _zp + .035) / 2), (.16, _t, _zp + .035 - _zi), clampMat, 'CPO_FIBERS', .012)
    box('Fiber cable clamp', (_cx, (BOARD_TOP + _ly + _cr + .04) / 2, _s * _zp), (.07, _ly + _cr + .04 - BOARD_TOP, .07), clampMat, 'CPO_FIBERS', .01)
    _fscrew(_cx, _ly + _cr + .052, _s * _zp, 'CPO_FIBERS', .028)
print('IFX_CPO_PARTS front panel', json.dumps({'deck': [_x0, _x1, _zc], 'bezelTop': _ys[-1], 'posts': len(DK['posts']), 'clamps': len(RP['clamps'])}))
