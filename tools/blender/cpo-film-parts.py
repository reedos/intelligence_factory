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
    lean((x, y0 + height * .47, z), d(length * .56, width * .94, height * .94), capBody, role, skip='blr' if along_x else 'bkf')
    for s in (-1, 1):
        off = s * length * .39
        lean((x + off, y0 + height / 2, z) if along_x else (x, y0 + height / 2, z + off), d(length * .22, width, height), capEnd, role)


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
# on the package substrate: a bank in each open corner beside the land (12/27/2026: 34 a corner, the corners were nearly
# bare), its rows turned by a quarter from one to the next
PKG_TOP = 1.04
for sx in (-1, 1):
    for sz in (-1, 1):
        for i in range(5):
            for j in range(5):
                _cap(sx * (3.0 + i * .19), PKG_TOP, sz * (1.72 + j * .24), .1, .05, .05, bool(j % 2), 'CPO_RING_PACKAGE'); _caps += 1
        for i in range(4):
            _cap(sx * (2.96 + i * .25), PKG_TOP, sz * 3.12, .2, .125, .11, False, 'CPO_RING_PACKAGE'); _caps += 1
        for i in range(5):
            _cap(sx * (2.98 + i * .19), PKG_TOP, sz * 3.6, .1, .05, .05, False, 'CPO_RING_PACKAGE'); _caps += 1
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
        tube('MPO cable leg', round_corners([[MP['plug'] + .08, y, ze], [MP['plug'] + .3, y, zp], [MP['back'] - .33, y, zp]], radius=.12, steps=4), .026, jacket, 'CPO_FIBERS', 6)
        box('Connector strain relief boot', (MP['back'] - .4, y, zp), (.2, .11, .2), boot, 'CPO_FIBERS', .03)
        box('MPO plug', (MP['back'] - .14, y, zp), (.36, .18, .44), bfc, 'CPO_FIBERS', .025)
    # the twin adapter: a molded body whose face opens in two ports, each with its key slot over it; a ferrule deep in each
    _yc = [y - MP['cellH'] / 2, y - .115, y + .115, y + .165, y + MP['cellH'] / 2]
    _zcut = [z - MP['cellW'] / 2, z + MP['cellW'] / 2] + [z + s_ * MP['port'] + q_ for s_ in (-1, 1) for q_ in (-.24, -.07, .07, .24)]
    def _open(u, v):
        d_ = min(abs(u - z - MP['port']), abs(u - z + MP['port']))
        return (abs(v - y) < .115 and d_ < .24) or (.115 < v - y < .165 and d_ < .07)
    panel('MPO adapter', grid(_zcut, _yc, _open), ADAPTER_FRONT - .2, ADAPTER_FRONT, adapterMat, 'CPO_ELS', at=FACE, bevel=.014)
    lean(((MP['back'] + ADAPTER_FRONT - .2) / 2, y, z), (ADAPTER_FRONT - .2 - MP['back'], MP['cellH'] - .03, MP['cellW'] - .03), adapterMat, 'CPO_ELS', skip='')
    for s_ in (-1, 1):
        lean((ADAPTER_FRONT - .19, y + .02, z + s_ * MP['port']), (.012, .29, .48), portMat, 'CPO_ELS', skip='blktf')
        chamfered((ADAPTER_FRONT - .15, y, z + s_ * MP['port']), (.1, .11, .30), bfc, 'CPO_ELS', .015)
print('IFX_CPO_PARTS mpo cells', len(RP['mpoCells']))

# ---- the external laser sources ----
# (12/27/2026, Reed's close-up review against photos of the switch's front and NVIDIA's render of the open one) Behind the
# panel each module sits in its own sheet-metal cage, perforated over its inner end; in front of it stands its nose: a
# box of thin upright cooling fins over a black latch block with a small window and one blank white label, a steel
# clip at each end of the block. As installed, no pull loop. Number, place, length and laser exit unchanged.
ES = RP['els']; TOP = ES['top']                                # the module's top at the panel; its body is EH tall inside
BOT = EY - EH / 2
cageMat = material('Laser cage frame', (.40, .405, .41), .85, .42)
cageTop = material('Laser cage cover steel', (.44, .44, .435), 1, .42)          # the covers' own sheet: brushed, seen from above in every wide view
noseMat = material('Laser module nose plating', (.60, .555, .485), 1, .36)     # warm nickel plate, as in the photo of the installed switch
noseFin = elsFin
finChan = material('Laser module fin channel', (.055, .056, .06), .3, .6)       # the fins' sides, in each other's shade
beamMat = material('Front panel beam', (.20, .205, .215), .8, .45)
latchMat = material('Laser module latch block', (.030, .034, .046), 0, .5)      # blue-black molding
labelMat = material('Laser module blank label', (.80, .80, .80), 0, .55)
bezelGold = material('Front panel champagne', (.62, .52, .385), .45, .48)
bezelPost = material('Front panel champagne post', (.55, .455, .33), .45, .42)
NFIN = 10
NOSE1 = X0 + LEN                                              # the nose's front
_fx = PANEL + .1                                              # the panel's face
for z in RP['elsZ']:
    H = EW / 2
    # the body inside, dark behind the perforations
    lean((X0 + LEN / 2 - .1, (BOT + TOP) / 2 - .06, z), (LEN - 2.4, TOP - BOT - .2, EW - .06), elsBody, 'CPO_ELS', skip='b')
    lean((X0 + 1.3, TOP - .10, z), (2.4, .02, EW - .02), portMat, 'CPO_ELS')
    lean((X0 + .12, (BOT + TOP) / 2, z), (.02, TOP - BOT - .05, EW - .04), dark, 'CPO_ELS', skip='btkf')
    # the cage: a top with six by four square holes over the inner end, an end wall with upright slots, two sides
    hx, hz = [X0 + .22 + k * .34 for k in range(4)], [(k - 2.5) * .335 for k in range(6)]
    cells = grid([X0, PANEL - .1] + [h + s_ * .115 for h in hx for s_ in (-1, 1)], [-H - .03, H + .03] + [h + s_ * .115 for h in hz for s_ in (-1, 1)],
                 lambda u, v: any(abs(u - h) < .115 for h in hx) and any(abs(v - h) < .115 for h in hz))
    panel('Laser cage top', [[(u, v + z) for u, v in c] for c in cells], TOP - .02, TOP + .02, cageTop, 'CPO_ELS', bevel=0)
    sl = [(k - 4) * .235 for k in range(9)]
    def _slot(u, v):
        if EY - .16 < v < EY + .16: return abs(u) < .33                       # the laser exit, in its receptacle
        return EY + .24 < v < TOP - .14 and any(abs(u - q) < .075 for q in sl)
    cells = grid([-H - .03, H + .03, -.33, .33] + [q + s_ * .075 for q in sl for s_ in (-1, 1)], [BOT, EY - .16, EY + .16, EY + .24, TOP - .14, TOP - .02], _slot)
    panel('Laser cage end', [[(u + z, v) for u, v in c] for c in cells], X0 + .0, X0 + .04, cageMat, 'CPO_ELS', at=FACE, bevel=0)
    for s_ in (-1, 1):
        lean(((X0 + PANEL - .1) / 2, (BOT + TOP) / 2, z + s_ * (H + .015)), (PANEL - .1 - X0, TOP - BOT - .042, .03), cageMat, 'CPO_ELS')
        # the folded edge down each side of the cover, standing a little over it, its tabs riveted through (second round: hairline marks until then)
        chamfered(((X0 + 1.62 + PANEL - .1) / 2, TOP + .032, z + s_ * (H - .035)), (PANEL - .1 - X0 - 1.62, .065, .13), cageTop, 'CPO_ELS', .018)
        for k in range(4):
            turned('Cage rivet', X0 + 2.1 + k * 1.64, z + s_ * (H - .035), [(.038, TOP + .060), (.038, TOP + .070), (.026, TOP + .080)], cageMat, 'CPO_ELS', 10)
    # the cover's one-piece sheet, a step up from the perforated end, with a long shallow stiffening bead pressed in it
    chamfered(((X0 + 1.62 + PANEL - .1) / 2, TOP + .024, z), (PANEL - .1 - X0 - 1.62, .038, EW - .19), cageTop, 'CPO_ELS', .018)
    for s_ in (-1, 1): chamfered((X0 + 4.55, TOP + .046, z + s_ * .52), (4.9, .022, .11), cageTop, 'CPO_ELS', .020)
    # ---- the nose, in front of the panel ----
    n0, n1 = _fx - .02, NOSE1
    y0, yb0, yb1, yf0, yf1 = BOT - .03, BOT + .05, BOT + .79, BOT + .89, TOP - .07      # its foot, the block, the fins' floor and ceiling
    nl = n1 - n0; nx = (n0 + n1) / 2
    lean((nx + .03, (y0 + yb0) / 2, z), (nl + .06, yb0 - y0, EW - .04), noseMat, 'CPO_ELS', skip='l')                  # the tray under it, a lip in front
    # the lid over the fins, let in between the two side walls, which stand a little over it as thin rails (NVIDIA's render)
    chamfered((nx, (yf1 + TOP + .01) / 2, z), (nl, TOP + .01 - yf1, EW - .09), noseMat, 'CPO_ELS', .02)
    chamfered((_fx + .10, TOP + .022, z), (.20, .026, EW - .16), noseMat, 'CPO_ELS', .012)                             # a pressed step along the panel
    lean((nx - .05, yf1 - .003, z), (nl - .1, .006, EW - .06), finChan, 'CPO_ELS', skip='tlkf')
    chamfered((nx + .012, (yb1 + .02 + yf0) / 2, z), (nl + .024, yf0 - yb1 - .02, EW), noseMat, 'CPO_ELS', .015)       # the ledge between block and fins
    for s_ in (-1, 1):
        chamfered((nx, (y0 + TOP + .055) / 2, z + s_ * (H - .02)), (nl, TOP + .055 - y0, .04), noseMat, 'CPO_ELS', .012)   # the two side walls, up past the lid
        lean((nx, yb1 + .055, z + s_ * (H + .002)), (nl - .03, .012, .006), dark, 'CPO_ELS', skip='b')             # the seam between the fins' box and the module's body
        lean((n1 + .004, (yf0 + yf1) / 2, z + s_ * (H - .035)), (.03, yf1 - yf0, .07), noseMat, 'CPO_ELS', skip='btl')
    for k in range(NFIN):
        dz = (k - (NFIN - 1) / 2) * (EW - .1) / NFIN
        lean((nx - .08, (yf0 + yf1) / 2, z + dz), (nl - .16, yf1 - yf0, .030), finChan, 'CPO_ELS', skip='btlr')
        lean((n1 - .06, (yf0 + yf1) / 2, z + dz), (.06, yf1 - yf0, .038), noseMat, 'CPO_ELS', skip='btl')      # its bare front edge
    lean((n0 + .05, (yf0 + yf1) / 2, z), (.02, yf1 - yf0, EW - .1), dark, 'CPO_ELS', skip='btlkf')                    # the dark between them
    lean((nx - .05, yf0 + .003, z), (nl - .1, .006, EW - .08), finChan, 'CPO_ELS', skip='blrkf')
    # the latch block: a black face with its small window; bare metal and one line inside; a blank label beside it
    bh = .93; wz, wh, wy = -.03, .185, (yb0 + yb1) / 2
    cells = grid([-bh, bh, wz - wh, wz + wh], [yb0, yb1, wy - .2, wy + .2], lambda u, v: abs(u - wz) < wh and abs(v - wy) < .2)
    panel('Laser module latch block', [[(u + z, v) for u, v in c] for c in cells], n1 - .16, n1 + .03, latchMat, 'CPO_ELS', at=FACE, bevel=.02, round_=.03)
    lean((nx - .08, wy, z), (nl - .16, yb1 - yb0, 2 * bh), latchMat, 'CPO_ELS', skip='btlr')
    lean((n1 - .15, wy, z + wz), (.02, .41, .38), noseMat, 'CPO_ELS', skip='btlkf')
    lean((n1 - .135, wy - .07, z + wz), (.02, .025, .37), noseFin, 'CPO_ELS', skip='lkf')
    panel('Laser module label', [[(z - .52 + u, wy + v) for u, v in quad_outline(-.215, .215, -.225, .225)[0]]], n1 + .034, n1 + .052, labelMat, 'CPO_ELS', at=FACE, bevel=0, round_=.05)
    for s_ in (-1, 1):                                        # the steel clip at each end of the block, its spring leaf proud of it
        chamfered((nx + .01, wy, z + s_ * (bh + .10)), (nl + .02, yb1 - yb0 + .05, .17), noseMat, 'CPO_ELS', .012)
        lean((n1 + .035, wy, z + s_ * (bh + .125)), (.03, yb1 - yb0 - .06, .09), noseMat, 'CPO_ELS', skip='l')
        lean((n1 + .021, wy, z + s_ * (bh + .055)), (.003, yb1 - yb0 - .02, .018), dark, 'CPO_ELS', skip='l')
    chamfered((n1 - .12, y0 + .02, z + .9), (.34, .07, .2), noseMat, 'CPO_ELS', .015)                                  # the latch's foot, at one end
    lean((_fx + .012, (y0 + TOP) / 2 + .01, z), (.024, TOP - y0 + .1, EW + .1), dark, 'CPO_ELS', skip='l')            # the EMI gasket round it, on the panel
    # the host connector under the inner end and the receptacle frame round the laser exit, as before
    box('Laser module connector', (X0 + .9, BOT - .104, z), (1.2, .2, EW - .5), black, 'CPO_ELS', .02)
    for dy in (-.13, .13): lean((X0 - .08, EY + dy, z), (.16, .05, .62), black, 'CPO_ELS', skip='')
    for dz in (-.29, .29): lean((X0 - .08, EY, z + dz), (.16, .21, .04), black, 'CPO_ELS', skip='')
    lean((X0 - .06, EY, z), (.04, .18, .5), fiberCw, 'CPO_ELS', skip='')
print('IFX_CPO_PARTS laser modules', len(RP['elsZ']), 'fins', NFIN)

# ---- the front panel: its board, the shelf under the laser modules, and the bezel's port field ----
def front_board(x1, role, MB=13.6):
    """The motherboard, on to the front panel: the same laminate under the one picture that covers the whole board
    (cpo-board-parts.py board_uv). It laps the motherboard's edge and stands 40 um proud of it, so the two read as one."""
    x0 = MB / 2 - .42
    board_uv(panel('Front panel board', quad_outline(x0, x1, -MB / 2, MB / 2), -.074, .074, pcb, role, bevel=0))
    for y_ in (-.05, -.012, .03): lean(((x0 + x1) / 2, y_, MB / 2), (x1 - x0, .008, .008), laminate, role, skip='kb')


front_board(PANEL - .1, 'CPO_ELS')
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
# the bezel: one champagne plate, the laser bays along the top, under them a window for each twin MPO adapter
_z0, _z1 = edges[0], edges[-1]
_ch, _cw = MP['cellH'], MP['cellW']
_bay0, _bay1 = BOT - .05, TOP + .03                               # a bay's opening
_colz = [(k - (MP['cols'] - 1) / 2) * MP['pitch'] for k in range(MP['cols'])]
_ptop = TOP + .42                                                 # the panel's top
_us = [_z0, _z1] + [v for z in _zs for v in (z - EW / 2 - .02, z + EW / 2 + .02)] + [v for z in _colz for v in (z - _cw / 2, z + _cw / 2)]
_vs = [-.12, _bay0, _bay1, _ptop] + [v for y in MP['rows'] for v in (y - _ch / 2, y + _ch / 2)]
def _bezel_open(u, v):
    if _bay0 < v < _bay1: return any(abs(u - z) < EW / 2 + .02 for z in _zs)
    return any(abs(v - y) < _ch / 2 for y in MP['rows']) and any(abs(u - z) < _cw / 2 for z in _colz)
panel('Front panel bezel', grid(_us, _vs, _bezel_open), PANEL - .1, _fx, bezelGold, 'CPO_ELS', at=FACE, bevel=.015)
# the steel beam behind its top edge, screwed down, as NVIDIA's render shows it
panel('Front panel beam', quad_outline(PANEL - .95, PANEL - .1, _z0 + .06, _z1 - .06), TOP + .12, _ptop - .04, beamMat, 'CPO_ELS', bevel=.02)
for _k in range(6): turned('Beam screw', PANEL - .5, -5.6 + _k * 2.24, [(.075, _ptop - .04), (.075, _ptop - .032), (.05, _ptop - .032), (.045, _ptop - .06)], dark, 'CPO_ELS', 10)
# the two rounded end posts: an extrusion with a flat back plate and a round grip standing out in front (NVIDIA's render)
for _s in (-1, 1):
    _pz, _px, _r = _s * (_z1 + .34), PANEL + .95, .34
    arc = [(_px + _r * math.cos(math.radians(a)), _pz + _s * _r * math.sin(math.radians(a))) for a in range(-90, 181, 18)]
    prof = arc + [(_px - _r, _pz + _s * .02), (PANEL + .38, _pz + _s * .02), (PANEL + .30, _pz - _s * .02), (PANEL + .30, _pz + _s * .34), (PANEL - .55, _pz + _s * .34), (PANEL - .55, _pz + _s * .24), (PANEL - .1, _pz + _s * .24), (PANEL - .1, _pz - _s * .30), (PANEL + .22, _pz - _s * .30), (PANEL + .30, _pz - _s * .34)]
    panel('Front panel post', [prof if _s > 0 else prof[::-1]], -.16, _ptop + .1, bezelPost, 'CPO_ELS', bevel=.025, sharp=28)
    for _y in (.6, _ptop - .5):                                    # its two screws, on the side plate
        for r_, m_, o_ in ((.105, dark, .002), (.09, edge, .006), (.035, dark, .009)):
            pts = [(PANEL - .32 + r_ * math.cos(math.tau * k / 12), _y + r_ * math.sin(math.tau * k / 12), _pz + _s * (.34 + o_)) for k in range(12)]
            _put('CPO_ELS', m_, pts, [tuple(range(12)) if _s > 0 else tuple(reversed(range(12)))])
# ---- the clamp bars that carry each flank's bundle: a saddle under and a cap over the cables, on a post ----
_ly, _cr = RP['laneY'], RP['cableR']
for _cx, _s, _r0, _r1 in RP['clamps']:
    _zi, _zp = _r0 - _cr - .05, DK['half'] - .045                 # the bar's inner end; its post at the board's edge
    for _y, _t in ((_ly - _cr - .02, .04), (_ly + _cr + .02, .04)):
        box('Fiber cable clamp', (_cx, _y, _s * (_zi + _zp + .035) / 2), (.16, _t, _zp + .035 - _zi), clampMat, 'CPO_FIBERS', .012)
    box('Fiber cable clamp', (_cx, (BOARD_TOP + _ly + _cr + .04) / 2, _s * _zp), (.07, _ly + _cr + .04 - BOARD_TOP, .07), clampMat, 'CPO_FIBERS', .01)
    _fscrew(_cx, _ly + _cr + .052, _s * _zp, 'CPO_FIBERS', .028)
print('IFX_CPO_PARTS front panel', json.dumps({'deck': [_x0, _x1, _zc], 'bezelTop': _ptop, 'posts': len(DK['posts']), 'clamps': len(RP['clamps'])}))
