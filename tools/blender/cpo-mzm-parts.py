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
#
# Everything here belongs to the Mach-Zehnder design only: CPO_MZM_PACKAGE and CPO_MZM_LASERS.

_mzm_caps = 0
for _x, _z, _l, _w, _h, _ax in BL0['caps']:
    _cap(_x, MZM_SUB[1], _z, _l, _w, _h, bool(_ax), 'CPO_MZM_PACKAGE'); _mzm_caps += 1

cageMat = material('Laser cage frame', (.34, .37, .40), .75, .5)
_role = 'CPO_MZM_LASERS'
_pz, _W, _rows = BL0['plsZ'], PL['w'], PL['rows']
_x0, _x1 = PL['x0'] + .12, PL['panel'] - .1                      # behind the laser exits, up to the bezel's inner face
_zc = _pz[-1] + _W / 2 + .12                                     # the frame's half width
_xm, _len = (_x0 + _x1) / 2, _x1 - _x0
_board_top, _top = .07, 2.26                                     # the motherboard's top; the frame's top: over the upper fins (2.15), under the data ribbons that pass over it (2.35)
_body = PL['h'] * .62                                            # the module body's height (build-cpo.py)

# the motherboard, on to the front panel: the same laminate, painted with the same board art at runtime. It laps the
# motherboard's rounded edge and stands 40 um proud of it, so the two read as one board; its picture is the
# motherboard's own, mirrored at the joint, at the same scale (the motherboard's top spans 0-1 over 13.6 cm).
_MB, _fb0, _fb1 = 13.6, 6.8 - .07, PL['panel'] + .1
_fb = box('Front panel board', ((_fb0 + _fb1) / 2, 0, 0), (_fb1 - _fb0, .148, _MB), pcb, _role, 0, uv_top=True)
_uv = _fb.data.uv_layers['UVMap']
for _poly in _fb.data.polygons:
    if _poly.index != 3: continue
    for _li in _poly.loop_indices:
        _u, _v = _uv.data[_li].uv
        _xw = _fb0 + _u * (_fb1 - _fb0)
        _uv.data[_li].uv = (min(1.0, 1 - (_xw - _MB / 2) / _MB), _v)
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
# the bezel stood 0.8 mm clear of the board: a sill closes it
box('Front panel bezel', (PL['panel'], (_board_top + .15) / 2 + .02, 0), (.2, .15 - _board_top + .04, 2 * (_pz[-1] + _W / 2 + .4)), bezel, _role, 0)
print('IFX_CPO_MZM_PARTS', json.dumps({'capacitors': _mzm_caps, 'cage': [_x0, _x1, _zc]}))
