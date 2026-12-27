# The Broadcom-style package's grounding parts (12/12/2026, Reed: "everything seems like its floating in air ... the
# asymmetry of how the light engines are mounted seems really off"). Run by build-cpo.py in its own globals, after
# cpo-film-parts.py (it uses that file's _cap).
#
#   capacitors    decoupling capacitors on the build-up layers, at the places side-geometry.js BAILLY_CAPS lists (the
#                 runtime paints a pad pair under each: cpo-variants.js mzmSubstrateTex).
#   laser cage    the sixteen pluggable laser modules stood in the air beside the board, two rows of them on nothing.
#                 Now the motherboard runs on under them to the front panel, and they sit in a two-tier cage frame on
#                 it: a shelf under each row, a guide rail between neighbours, posts down to the board, a top frame
#                 and a sill under the bezel. The frame is drawn open, with no sheet-metal skin, so the modules stay in
#                 view. Representative: Broadcom shows the modules and that they plug in at the front panel (Hot Chips
#                 2024 slide 7), not their cage.
#   port field    (12/13/2026, Reed: "tons of light engines ... effectively routing to nothing") the front panel's
#                 128 duplex LC ports over the laser bays, a block of 4 x 4 per tile over that tile's two laser
#                 modules, in a bezel grown to hold them; behind each block the tile's cable ends in a breakout whose
#                 16 fiber pairs fan out to the block's adapters (Broadcom's cable assembly and system photo, Hot
#                 Chips 2024 slides 7 and 12; the count is the Bailly release's). Sizes representative. (2 x 8 on
#                 the first drawing that day, a wall 2.4 cm tall over the bays: Reed, "That looks even worse".)
#   cable clamps  (12/13/2026) a clamp over each flank's three cables on the package substrate's rim, and a cross
#                 rail on the cage's top where the cables leave it for their breakouts. Representative, after the
#                 clamp bars across the cable bundles in Broadcom's system photo (slide 12).
#
#   lid           (12/13/2026, Reed, with Broadcom's photo of the package: "Can you package it closer and with a cover
#                 like the th5 looks?") the nickel-plated lid on the build-up block: a window over the switch die
#                 with rounded corners, a lobe to each corner with an open counterbored mounting hole in a shallow
#                 pocket and a set screw beside it, and off each edge of the window a bay under a clear cover that
#                 holds that side's two engines and their fiber connectors. A cover is one block: a thick frosted
#                 rim with rounded corners, a clear pane let into its top, and a screw ear at each inner corner on
#                 the lid; it hangs out past the lid's edge and the block's. Its own group, CPO_MZM_LID: the runtime
#                 lifts it off with Open package. The outline is Broadcom's (side-geometry.js BAILLY_LID); sizes,
#                 screws and finish representative. No maker's mark, part number or code is drawn, and not the
#                 spring clips Broadcom's photo shows over each engine: they would hide the engines' floorplan.
#
# Everything here belongs to the Mach-Zehnder design only: CPO_MZM_PACKAGE, CPO_MZM_LID, CPO_MZM_LASERS and
# CPO_MZM_FIBERS.

# ---- the lid ----
LD = BL0['lid']; _lh, (_ly0, _ly1), _lw, _wr = LD['half'], LD['y'], LD['window'], LD['round']
_br, _bh = LD['bay']['r'], LD['bay']['half']
(_p0, _p1), _pd, _hole, (_cbore, _thru) = LD['pocket'], LD['pocketDepth'], LD['hole'], LD['bore']
assert _lw - _wr < _lw < _bh < _br < _p0 < _p1 < _lh, 'the lid: its cut lines are out of order'
# (the runtime sets these three finishes itself, side-cpo-blender.js: the nickel here is the same, as linear colour;
# the covers are clear acrylic there, light passing through them, and only a stand-in here)
lidNickel = material('Package lid nickel', (.235, .202, .165), .65, .45)
coverRim = material('Engine cover frosted rim', (.82, .88, .93), 0, .6, .6)
coverPane = material('Engine cover clear pane', (.9, .95, 1.0), 0, .04, .08)


def plate(name, cells, y0, y1, mat, role, bevel=.03):
    """One solid from flat cells ([x, z] outlines that share their edges), y0 to y1: coplanar cells merge, so the
    plate bevels and shades as one machined part."""
    bm = bmesh.new(); seen = {}
    def vert(x, z):
        key = (round(x, 5), round(z, 5))
        if key not in seen: seen[key] = bm.verts.new(world((x, y1, z)))
        return seen[key]
    for cell in cells: bm.faces.new([vert(x, z) for x, z in cell])
    bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts[:], edges=bm.edges[:])
    out = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, verts=[e for e in out['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, (y0 - y1) * CM))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces: f.smooth = True
    mesh = bpy.data.meshes.new(name); bm.to_mesh(mesh); bm.free()
    o = bpy.data.objects.new(name, mesh); S.collection.objects.link(o); o.parent = groups[role]; mesh.materials.append(mat)
    if bevel:
        mod = o.modifiers.new('Manufactured edge radius', 'BEVEL'); mod.width = bevel * CM; mod.segments = 3; mod.limit_method = 'ANGLE'
    mod = o.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL'); mod.keep_sharp = True
    return o


def rounded(x0, x1, z0, z1, r, n=5):
    """A rounded rectangle's outline: 4 * (n + 1) points."""
    x0, x1, z0, z1 = min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1)
    return [(cx + r * math.cos(math.radians(a0 + 90 * k / n)), cz + r * math.sin(math.radians(a0 + 90 * k / n)))
            for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180), (x1 - r, z0 + r, 270)) for k in range(n + 1)]


def ring_cells(outer, inner):
    """The cells between two outlines with the same number of points."""
    n = len(outer)
    return [[outer[i], outer[(i + 1) % n], inner[(i + 1) % n], inner[i]] for i in range(n)]


def circle(cx, cz, r, n=24): return [(cx + r * math.cos(2 * math.pi * k / n), cz + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def square_on_rays(cx, cz, half, n=24):
    """A square's outline cut by the same n rays as circle()'s points (n a multiple of 8, so its corners are points)."""
    return [(cx + half * math.cos(a) / max(abs(math.cos(a)), abs(math.sin(a))), cz + half * math.sin(a) / max(abs(math.cos(a)), abs(math.sin(a))))
            for a in (2 * math.pi * k / n for k in range(n))]


# the plate, as a grid of cells cut at the window's, the bays' and the pockets' lines: every cell but the window's,
# the four bays' and the four pockets'; a fillet in each corner of the window
_lines = [_lw - _wr, _lw, _bh, _br, _p0, _p1, _lh]
_g = [-v for v in reversed(_lines)] + _lines
_cells = []
for _i in range(len(_g) - 1):
    for _j in range(len(_g) - 1):
        _x0, _x1, _z0, _z1 = _g[_i], _g[_i + 1], _g[_j], _g[_j + 1]
        _ax, _az = abs(_x0 + _x1) / 2, abs(_z0 + _z1) / 2
        if (_ax > _br and _az < _bh) or (_az > _br and _ax < _bh): continue                     # a bay
        if _p0 < _ax < _p1 and _p0 < _az < _p1: continue                                        # a pocket
        if _ax < _lw and _az < _lw:                                                             # the window ...
            if _ax > _lw - _wr and _az > _lw - _wr:                                             # ... but for its corners' fillets
                _sx, _sz = math.copysign(1, _x0 + _x1), math.copysign(1, _z0 + _z1)
                _arc = [(_sx * (_lw - _wr + _wr * math.cos(math.radians(a))), _sz * (_lw - _wr + _wr * math.sin(math.radians(a)))) for a in (90, 67.5, 45, 22.5, 0)]
                _cells.append([(_sx * _lw, _sz * _lw)] + _arc)
            continue
        _cells.append([(_x0, _z0), (_x0, _z1), (_x1, _z1), (_x1, _z0)])
plate('Package lid', _cells, _ly0, _ly1, lidNickel, 'CPO_MZM_LID', .035)
# each lobe: the pocket's floor around an open counterbore, the counterbore's floor around the through hole (the
# build-up block shows at its bottom), and a set screw beside the pocket
_pm, _ph = (_p0 + _p1) / 2, (_p1 - _p0) / 2
for _sx in (-1, 1):
    for _sz in (-1, 1):
        _hx, _hz = _sx * _hole, _sz * _hole
        plate('Lid mounting pocket', ring_cells(square_on_rays(_sx * _pm, _sz * _pm, _ph), circle(_hx, _hz, _cbore)), _ly0, _ly1 - _pd, lidNickel, 'CPO_MZM_LID', .012)
        plate('Lid counterbore', ring_cells(circle(_hx, _hz, _cbore), circle(_hx, _hz, _thru)), _ly0, _ly1 - _pd - .16, lidNickel, 'CPO_MZM_LID', .01)
        _q = (_sx * (_bh + (_p0 - _bh) * .55), _ly1 + .005, _sz * _pm)
        cylinder('Lid set screw', _q, .075, .012, edge, 'CPO_MZM_LID', 12); cylinder('Lid set screw socket', (_q[0], _q[1] + .004, _q[2]), .04, .008, dark, 'CPO_MZM_LID', 6)
# the pin-1 mark: an engraved triangle on one lobe, pointing at its corner
_tx, _tz, _ts = -(_bh + (_p0 - _bh) * .55), _p0 - .22, .13
plate('Lid pin-1 mark', [[(_tx - _ts, _tz - _ts * .6), (_tx - _ts * .1, _tz + _ts * .9), (_tx + _ts * .8, _tz - _ts * .2)]], _ly1 + .0005, _ly1 + .004, dark, 'CPO_MZM_LID', 0)
# the four clear covers, each one block of acrylic hollowed out underneath: walls with rounded corners under a top
# plate, frosted round its edge (the machined faces) and polished clear in a window over the engines, and a screw ear
# at each inner corner, on the lid
CV = LD['cover']; (_cr0, _cr1), _chl, _ctop = CV['r'], CV['half'], CV['top']
_rim, _crad, _slab, _band, _ear = CV['rim'], CV['round'], CV['slab'], CV['band'], CV['ear']
_sh, _stop = CV['slot']['half'], CV['slot']['top']
# a slot's outline across the wall, (along, height): open below the cover's foot, straight sides, a half round on top
_slot = [(-_sh, _ly0 - .05), (_sh, _ly0 - .05)] + [(_sh * math.cos(math.pi * k / 12), _stop - _sh + _sh * math.sin(math.pi * k / 12)) for k in range(13)]
_slots = 0


def slot_cutter(role, slots):
    """One mesh of prisms, one per slot: `slots` is a list of outlines, each a list of world points across the wall
    at its inner face and the same at its outer face."""
    bm = bmesh.new()
    for inner, outer in slots:
        a = [bm.verts.new(world(p)) for p in inner]; b = [bm.verts.new(world(p)) for p in outer]; n = len(a)
        bm.faces.new(a); bm.faces.new(list(reversed(b)))
        for k in range(n): bm.faces.new([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new('Cover slot cutter'); bm.to_mesh(mesh); bm.free()
    o = bpy.data.objects.new('Cover slot cutter', mesh); S.collection.objects.link(o); o.parent = groups[role]
    return o


def cover_body(name, outer, wall, window, y0, y1, slab, mat, role, bevel=.03, cut=None):
    """A cover's frosted part as one solid: its walls (between the outlines `outer` and `wall`, y0 to y1) and, on them,
    the border of its top plate (in to the window's outline, `slab` thick). One mesh, so no seam shows on top. `cut`:
    a cutter object whose prisms are taken out of it (the cable slots) before its edges are rounded; then deleted."""
    bm = bmesh.new(); seen = {}
    def vert(x, z):
        key = (round(x, 5), round(z, 5))
        if key not in seen: seen[key] = bm.verts.new(world((x, y1, z)))
        return seen[key]
    key = lambda f: tuple(round(v, 6) for v in f.calc_center_median()[:2])
    walls = {key(bm.faces.new([vert(x, z) for x, z in cell])) for cell in ring_cells(outer, wall)}
    for cell in ring_cells(wall, window): bm.faces.new([vert(x, z) for x, z in cell])
    out = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])                       # the plate's underside ...
    bmesh.ops.translate(bm, verts=[e for e in out['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, -slab * CM))
    under = [e for e in out['geom'] if isinstance(e, bmesh.types.BMFace) and key(e) in walls]
    assert len(under) == len(walls), 'the cover: its walls were not found under its top plate'
    out = bmesh.ops.extrude_face_region(bm, geom=under)                              # ... and the walls on down from it
    bmesh.ops.translate(bm, verts=[e for e in out['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, (y0 - y1 + slab) * CM))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces: f.smooth = True
    mesh = bpy.data.meshes.new(name); bm.to_mesh(mesh); bm.free()
    o = bpy.data.objects.new(name, mesh); S.collection.objects.link(o); o.parent = groups[role]; mesh.materials.append(mat)
    if cut is not None:
        mod = o.modifiers.new('Cable slots', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cut; mod.solver = 'EXACT'
        deps = bpy.context.evaluated_depsgraph_get(); cutMesh = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        o.modifiers.remove(mod); o.data = cutMesh; bpy.data.meshes.remove(mesh)
        cm = cut.data; bpy.data.objects.remove(cut); bpy.data.meshes.remove(cm)
        assert len(o.data.polygons) > 0, 'the cover: the slot cut left nothing'
    mod = o.modifiers.new('Manufactured edge radius', 'BEVEL'); mod.width = bevel * CM; mod.segments = 3; mod.limit_method = 'ANGLE'
    mod = o.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL'); mod.keep_sharp = True
    return o


for _side, (_ox, _oz) in enumerate(((1, 0), (0, 1), (-1, 0), (0, -1))):
    _tx, _tz = -_oz, _ox
    _at = lambda r, t: (_ox * r + _tx * t, _oz * r + _tz * t)
    _rect = lambda inset: (lambda a, b: (a[0], b[0], a[1], b[1]))(_at(_cr0 + inset, -(_chl - inset)), _at(_cr1 - inset, _chl - inset))
    _window = rounded(*_rect(_band), .09)
    # each tile's slot, straight out from its connector: the outline at the wall's inner face and at its outer face
    _across = lambda r, t: [(_at(r, t + u)[0], h, _at(r, t + u)[1]) for u, h in _slot]
    _cut = slot_cutter('CPO_MZM_LID', [[_across(r, _s * BL0['t']) for r in (_cr1 - _rim - .06, _cr1 + .06)] for _s in (-1, 1)])
    _slots += 2
    cover_body('Engine cover rim', rounded(*_rect(0), _crad), rounded(*_rect(_rim), max(_crad - _rim, .03)), _window, _ly0, _ctop, _slab, coverRim, 'CPO_MZM_LID', .035, cut=_cut)
    plate('Engine cover pane', [_window], _ctop - _slab, _ctop, coverPane, 'CPO_MZM_LID', 0)
    for _s in (-1, 1):
        _ex, _ez = _at(_cr0 + _ear, _s * (_chl + .04))
        cylinder('Engine cover ear', (_ex, (_ly1 + _ctop - .02) / 2, _ez), _ear, _ctop - .02 - _ly1, coverRim, 'CPO_MZM_LID', 20)
        screw(_ex, _ctop - .02 + .012, _ez, 'CPO_MZM_LID', r=.06)
print('IFX_CPO_MZM_LID', json.dumps({'half': _lh, 'y': [_ly0, _ly1], 'window': _lw, 'cells': len(_cells), 'covers': 4, 'coverTop': _ctop, 'coverSlab': _slab, 'coverBand': _band, 'slots': _slots}))

_mzm_caps = 0
for _x, _z, _l, _w, _h, _ax in BL0['caps']:
    _cap(_x, MZM_SUB[1], _z, _l, _w, _h, bool(_ax), 'CPO_MZM_PACKAGE'); _mzm_caps += 1

_role = 'CPO_MZM_LASERS'
_pz, _W, _rows = BL0['plsZ'], PL['w'], PL['rows']
_x0, _x1 = PL['x0'] + .12, PL['panel'] - .1                      # behind the laser exits, up to the bezel's inner face
_zc = _pz[-1] + _W / 2 + .12                                     # the frame's half width
_xm, _len = (_x0 + _x1) / 2, _x1 - _x0
_board_top, _top = .07, BL0['cage']['top']                       # the motherboard's top; the frame's top: over the upper fins (2.15), under the port field's fan-outs (2.6 and up)
_body = PL['h'] * .62                                            # the module body's height (build-cpo.py)

# the sixteen modules: a finned body, its nose in front of the panel with a black latch block (a small window in it) under
# the fins' ends, and the pull loop Broadcom's slide shows (12/27/2026; plain boxes with five ribs until then)
_front0 = PL['panel'] + .1; _n1 = PL['x0'] + PL['len']
for _z in _pz:
    for _y in _rows:
        _b0, _b1, _t1 = _y - _body / 2, _y + _body / 2, _y + PL['h'] / 2
        chamfered((PL['x0'] + PL['len'] / 2, _y, _z), (PL['len'] - .02, _body, _W), elsBody, _role, .03)
        lean(((PL['x0'] + .95 + _n1 - .06) / 2, _b1 + .012, _z), (_n1 - .06 - PL['x0'] - .95, .024, _W - .12), elsFin, _role)
        for _k in range(9):
            lean(((PL['x0'] + 1.0 + _n1 - .08) / 2, (_b1 + _t1) / 2, _z + (_k - 4) * .136), (_n1 - .08 - PL['x0'] - 1.0, _t1 - _b1, .03), elsFin, _role)
        for _s in (-1, 1):
            for _x in (PL['x0'] + .2, PL['x0'] + .75): turned('Module screw', _x, _z + _s * (_W / 2 - .16), [(.045, _b1), (.045, _b1 + .018), (.02, _b1 + .018), (.018, _b1 + .008)], edge, _role, 8)
            lean(((_front0 + _n1) / 2, (_b0 + _t1) / 2, _z + _s * (_W / 2 - .006)), (_n1 - _front0, _t1 - _b0, .024), nickel, _role)       # the nose's side walls
        lean(((_front0 + _n1) / 2, _t1 + .008, _z), (_n1 - _front0, .016, _W), nickel, _role)
        _q = grid([-.52, .52, -.10, .10], [_b0 + .04, _b1 - .05, _y - .12, _y + .08], lambda u, v: abs(u) < .1 and _y - .12 < v < _y + .08)
        panel('Laser module latch block', [[(u + _z, v) for u, v in c] for c in _q], _n1 - .04, _n1 + .05, latchMat, _role, at=FACE, bevel=.012)
        lean((_n1 - .01, _y - .02, _z), (.03, .2, .22), nickel, _role, skip='btlkf')
        for _s in (-1, 1): chamfered((_n1 + .01, _y, _z + _s * .585), (.07, _body - .02, .09), nickel, _role, .01)
        # the loop: a flat strap, out from the block's two ends and round in front of it
        _lp = [(_n1 + .03, -.40), (_n1 + .42, -.40), (_n1 + .56, -.34), (_n1 + .62, -.22), (_n1 + .62, .22), (_n1 + .56, .34), (_n1 + .42, .40), (_n1 + .03, .40)]
        _li = [(_n1 + .03, -.33), (_n1 + .40, -.33), (_n1 + .50, -.29), (_n1 + .55, -.19), (_n1 + .55, .19), (_n1 + .50, .29), (_n1 + .40, .33), (_n1 + .03, .33)]
        panel('Laser module pull loop', [[(x, v + _z) for x, v in (_lp[k], _lp[k + 1], _li[k + 1], _li[k])] for k in range(7)], _y + .10, _y + .15, black, _role, bevel=.01)
        lean((PL['x0'] - .06, _y, _z), (.04, .14, .4), fiberCw, _role, skip='')
        box('Laser module connector', (PL['x0'] + .7, _y - PL['h'] / 2 - .06, _z), (.9, .12, _W - .4), black, _role, 0)
pedges = [_pz[0] - _W / 2 - .4] + [(a + b) / 2 for a, b in zip(_pz, _pz[1:])] + [_pz[-1] + _W / 2 + .4]

# the motherboard, on to the front panel (front_board, cpo-film-parts.py)
front_board(PL['panel'] + .1, _role)
# a shelf under each row (its top is the modules' underside), and a guide rail between neighbours
_edges = [-(_zc - .06)] + [(a + b) / 2 for a, b in zip(_pz, _pz[1:])] + [_zc - .06]
for _y in _rows:
    _bottom = _y - _body / 2
    box('Laser cage shelf', (_xm, _bottom - .075, 0), (_len, .15, 2 * _zc), cageMat, _role, .01)
    for _e in _edges:
        box('Laser cage guide rail', (_xm, _bottom + .09, _e), (_len, .18, .03), cageMat, _role, 0)
# corner posts from the board to the top frame, thin struts behind every rail, and the top frame
for _px in (_x0 + .04, _x1 - .04):
    for _sz in (-1, 1):
        box('Laser cage post', (_px, (_board_top + _top) / 2, _sz * (_zc - .04)), (.08, _top - _board_top, .08), cageMat, _role, .008)
for _e in _edges[1:-1]:
    box('Laser cage strut', (_x0 + .02, (_board_top + _top) / 2, _e), (.04, _top - _board_top, .04), cageMat, _role, 0)
for _px in (_x0 + .04, _x1 - .04):
    box('Laser cage top rail', (_px, _top - .03, 0), (.08, .06, 2 * _zc), cageMat, _role, .008)
for _sz in (-1, 1):
    box('Laser cage top rail', (_xm, _top - .03, _sz * (_zc - .04)), (_len, .06, .08), cageMat, _role, .008)
# the tiles' cables cross the cage on its top: a cross rail under them where they leave it for their breakouts
box('Laser cage top rail', (BL0['cage']['rail'], _top - .03, 0), (.08, .06, 2 * _zc), cageMat, _role, .008)
# ---- the port field: 128 duplex LC ports over the laser bays, and each tile's fan-out behind its block ----
_LC = BL0['lc']
_front = _LC['x'] + .2                                            # the adapters stand a little proud of the bezel's face
_bw = (_LC['cols'] - 1) * _LC['colPitch'] + _LC['w'] + .06       # a block: four rows of four
_by0, _by1 = _LC['y0'] - _LC['h'] / 2 - .05, _LC['y0'] + (_LC['rows'] - 1) * _LC['rowPitch'] + _LC['h'] / 2 + .05
_ports = 0
for _t, _block in zip(BL0['tiles'], BL0['lcPorts']):
    _z = _t['elsZ']
    # the block: a molded body whose face opens in sixteen duplex ports, dark inside
    _hh, _hw = (_LC['h'] - .08) / 2, (_LC['w'] - .1) / 2
    _py = sorted({round(p[1], 5) for p in _block}); _pzs = sorted({round(p[2], 5) for p in _block})
    panel('LC adapter block', grid([_z - _bw / 2, _z + _bw / 2] + [v + q * _hw for v in _pzs for q in (-1, 1)], [_by0, _by1] + [v + q * _hh for v in _py for q in (-1, 1)],
          lambda u, v: any(abs(u - w) < _hw for w in _pzs) and any(abs(v - w) < _hh for w in _py)), _front - .1, _front, adapterMat, _role, at=FACE, bevel=.01)
    lean(((_LC['back'] + _front - .1) / 2, (_by0 + _by1) / 2, _z), (_front - .1 - _LC['back'], _by1 - _by0 - .02, _bw - .02), adapterMat, _role, skip='')
    lean((_front - .095, (_by0 + _by1) / 2, _z), (.012, _by1 - _by0 - .1, _bw - .1), portMat, _role, skip='blktf')
    for _x, _y, _pz in _block:                                    # the divider and the two ceramic sleeves of a duplex port
        lean((_front - .05, _y, _pz), (.08, 2 * _hh, .016), adapterMat, _role, skip='btl')
        for _s in (-1, 1): lean((_front - .07, _y, _pz + _s * .047), (.04, .04, .04), ivory, _role, skip='l')
    box('Fiber cable breakout', (_LC['fan'] - .06, BL0['lcY'], _z), (.34, .2, .2), boot, 'CPO_MZM_FIBERS', .05)
    for _x, _y, _pz in _block:
        chamfered((_x - .13, _y, _pz), (.3, .13, .24), bfc, 'CPO_MZM_FIBERS', .02)
        _ports += 1
# the bezel: one plate from the board up, two rows of laser bays and over them a window for each block of ports
_bz0, _bz1 = pedges[0], pedges[-1]
_tz = [t['elsZ'] for t in BL0['tiles']]; _top_ = _by1 + .16
_bay = [(y - _body / 2 - .02, y + PL['h'] / 2 + .03) for y in _rows]
_pl = BL0['plsZ']
def _bz_open(u, v):
    if any(a < v < b for a, b in _bay): return any(abs(u - z) < _W / 2 + .02 for z in _pl)
    return _by0 < v < _by1 and any(abs(u - z) < _bw / 2 for z in _tz)
panel('Front panel bezel', grid([_bz0, _bz1] + [z + q * (_W / 2 + .02) for z in _pl for q in (-1, 1)] + [z + q * _bw / 2 for z in _tz for q in (-1, 1)],
      [_board_top - .01, _top_, _by0, _by1] + [v for b in _bay for v in b], _bz_open), PL['panel'] - .1, PL['panel'] + .1, bezel, _role, at=FACE, bevel=.015)
# ---- a clamp over each flank's cables on the substrate's rim: two feet and a cap ----
_rim, _cr = MZM_SUB[0], BL0['cableR']
_capy = BL0['rimY'] + _cr + .02
for _cx, _s, _r0, _r1 in BL0['clamps']:
    _a, _b = _r0 - _cr - .1, _r1 + _cr + .1                        # the cables and, beside the outer two, a laser fiber each
    lean((_cx, (FLOOR + RIM - .003) / 2, _s * (_a + _b) / 2), (.3, RIM - .003 - FLOOR, _b - _a + .1), frameMat, 'CPO_MZM_FIBERS')   # a boss of the frame under it
    box('Fiber cable clamp', (_cx, _capy, _s * (_a + _b) / 2), (.16, .04, _b - _a), clampMat, 'CPO_MZM_FIBERS', .012)
    for _f in (_a + .015, _b - .015):
        box('Fiber cable clamp', (_cx, (_rim + _capy) / 2, _s * _f), (.16, _capy - _rim, .03), clampMat, 'CPO_MZM_FIBERS', 0)
print('IFX_CPO_MZM_PARTS', json.dumps({'capacitors': _mzm_caps, 'cage': [_x0, _x1, _zc], 'lcPorts': _ports, 'bezelTop': _by1 + .16, 'rim': _rim, 'clamps': len(BL0['clamps'])}))

flush()   # the small parts gathered from every script (cpo-kit-helpers.py)
