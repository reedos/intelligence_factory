"""Level 6 (the pluggable module): real parts in place of its stand-ins (12/09/2026).

What: a kit of ADDED pieces in the module's own coordinates (the frame of SourceArt/hd/assets/side/module-parts-v4.glb:
metres, the site's default exploded placement, +Y up in the file), so Unreal places each mesh where the module's other
high-detail pieces stand, with no offset:
  module-kit-board.glb   rides with the board (take-apart group 02): the two MPO receptacles, their bezel, the ferrules
                         with guide pins and fiber ends, the latches, the ribbon boots, the fiber array unit at the
                         photonic chip's edge
  module-kit-tab.glb     rides with the pull tab (group 05): the pull tab itself
Why: the 12/06 audit of the levels as film frames (Docs/AUDIT-1206.md) read the optical nose as "two plain boxes with a
diagram inside": each MPO port was a box with a square hole, a flat card at the back carrying squares for the guide
pins and dots for the fibers, and the fibers ran into the box's solid back. The pull tab was three flat bars.
Reed, 12/09/2026, on which level gets its stand-in parts rebuilt first: "Finish them all out".

What is modelled (representative: the site's port is smaller than a real MPO adapter, since two real ones do not fit
side by side in the module's width; the ferrule is real size):
  receptacle   a moulded housing on the site's own outline, with the plug cavity, a lead-in step at the mouth, the key
               slot in the outer side wall, core-out pockets on top and the opening for the ferrule
  latches      two sprung metal hooks in each cavity (top and bottom: the short sides of an upright MPO plug)
  ferrule      an MT ferrule, 2.5 x 6.4 mm, on the site's own place: twelve fiber ends at 0.25 mm in one column (125 um
               each; the four transmit and four receive positions keep the level's colours, the middle four are dark,
               as the site's card had them), two steel guide pins 0.7 mm across standing out of the face (the module
               side of an MPO pair carries the pins), and a holder rim round it
  boots        a ribbed strain relief on each housing's back, where the fibers go in
  bezel        the front plate with two rounded openings and the green key tab over each
  fiber array  the glass block at the photonic chip's edge as a V-groove base with a step, a lid over the fibers
               and a bead of adhesive on the step where they go under it
  pull tab     one moulded piece with rounded corners, a finger opening and grip ribs

Where the numbers come from: every place and size of what the kit replaces is read from module-parts-v4.glb at run time
(the pieces by their source names in module-parts-v4.json, their separate parts by connected geometry): the housings'
outline and cavity, the ferrules, the pin and fiber positions on the site's card, the bezel, the fiber array block, the
pull tab's bars. Typed in are only the details the site does not have (wall steps, latch and boot sizes, bevels).

What Unreal hides for it (kit.json "hide": source names in module-parts-v4.json): the MPO bezel, receptacles and
sleeves, every PART_MPO piece (rails, card, ferrules with the fiber array block, fiber dots) and the pull tab's ochre.

blender -b --factory-startup --python-exit-code 1 -P Tools/blender_hd/module_parts_kit_hd.py -- [out_dir] [preview_dir]
        [samples=64] [views=front,port,rear,fau,tab]
One mesh object per material, named "<material> G<group> P<part>" as the module's own pieces are (parts 70 and up).
Report lines start with MODULE_KIT."""
import sys, json, math, pathlib
import bpy, bmesh
from mathutils import Vector

ROOT = pathlib.Path('C:/Users/reedo/projects/if_unreal_59')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PLAIN = [a for a in argv if '=' not in a]
OPT = dict(a.split('=', 1) for a in argv if '=' in a)
OUT = pathlib.Path(PLAIN[0]).resolve() if PLAIN else ROOT / 'SourceArt/hd/assets/side-module-parts'
PREVIEW = pathlib.Path(PLAIN[1]).resolve() if len(PLAIN) > 1 else None
SAMPLES = int(OPT.get('samples', 64))
SRC = ROOT / 'SourceArt/hd/assets/side/module-parts-v4.glb'
SIDE = json.loads(SRC.with_suffix('.json').read_text(encoding='utf-8'))['pieces']
MM = .001

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SRC))
SOURCE = [o for o in bpy.data.objects if o.type == 'MESH']
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw


def piece(source, material=None):
    """the module's piece made from a source part (and material, where a part has several)"""
    hit = [n for n, src in SIDE.items() if any(s == source or s.startswith(source + ' ') or s.startswith(source + '__') for s in src)
           and (material is None or n.split(' | ')[-1].startswith(material) or n.startswith(material))]
    if len(hit) != 1:
        raise SystemExit(f'MODULE_KIT piece {source!r} {material!r}: {hit}')
    return bpy.data.objects[hit[0]]


def islands(o):
    """bounds in mm of each connected part of a piece, largest first"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    seen, out = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, pts = [v], []
        seen.add(v.index)
        while stack:
            a = stack.pop(); pts.append(o.matrix_world @ a.co)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen:
                    seen.add(b.index); stack.append(b)
        lo = Vector([min(p[i] for p in pts) / MM for i in range(3)]); hi = Vector([max(p[i] for p in pts) / MM for i in range(3)])
        out.append((lo, hi))
    bm.free()
    vol = lambda b: max(b[1].x - b[0].x, 1e-3) * max(b[1].y - b[0].y, 1e-3) * max(b[1].z - b[0].z, 1e-3)
    return sorted(out, key=vol, reverse=True)


# ---- measured from the module ----
REC = [islands(piece('MPO receptacle 1')), islands(piece('MPO receptacle 2'))]
FERR = sorted([b for b in islands(piece('PART_MPO', '10')) if b[0].x > 50], key=lambda b: b[0].y)
FAU = [b for b in islands(piece('PART_MPO', '10')) if b[0].x < 50][0]
CARD = islands(piece('PART_MPO', '07'))
PINS = [b for b in CARD if b[1].z - b[0].z > .5]
DARK = [b for b in CARD if b[1].z - b[0].z <= .5]
TX, RX = islands(piece('PART_MPO', '13')), islands(piece('PART_MPO', '14'))
BEZEL = islands(piece('MPO bezel', '11'))[0]
KEYS = [b for b in islands(piece('MPO bezel', '04')) if b[0].z > 26 and b[1].y - b[0].y > 1 and b[1].z - b[0].z > .3]
BOARD_TOP = islands(piece('PART_BOARD', '04'))[0][1].z
TAB = islands(piece('05_PULL_TAB', '12'))
PIC = islands(piece('PART_PIC', '08'))[0]
print('MODULE_KIT measured', 'receptacles', [[round(v, 2) for v in (*r[0][0], *r[0][1])] for r in REC], 'ferrules',
      [[round(v, 2) for v in (*f[0], *f[1])] for f in FERR], 'board top', round(BOARD_TOP, 3), 'pins', len(PINS), 'dark', len(DARK),
      'tx', len(TX), 'rx', len(RX), 'keys', len(KEYS), 'fau', [round(v, 2) for v in (*FAU[0], *FAU[1])])
assert len(FERR) == 2 and len(PINS) == 4 and len(DARK) == 8 and len(TX) == 8 and len(RX) == 8 and len(KEYS) == 2 and len(TAB) == 3


def fibers_at(x, half=.25):
    """where the module's fiber tubes cross a plane of constant x (mm): cluster centres (y, z)"""
    pts = []
    for src, m in (('PART_OPTICAL_ROUTES', '13'), ('PART_OPTICAL_ROUTES', '14')):
        o = piece(src, m)
        for v in o.data.vertices:
            p = (o.matrix_world @ v.co) / MM
            if abs(p.x - x) <= half:
                pts.append((round(p.y, 1), round(p.z, 1)))
    return sorted(set(pts))


for x in (55.0, 53.0, 51.5, 50.0, 48.0):
    f = fibers_at(x)
    for s in (-1, 1):
        mine = [p for p in f if p[0] * s > 0]
        if mine:
            print('MODULE_KIT fibers at x', x, 'side', s, 'y', min(p[0] for p in mine), max(p[0] for p in mine), 'z', min(p[1] for p in mine),
                  max(p[1] for p in mine), 'n', len(mine))

# ---- helpers ----
MATS, PARTS = {}, []       # material name -> (material, look); (object, file)
LOOKS = {}


def mat(name, rgb, metal, rough, finish=None, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 2.0
    LOOKS[name] = {'base': list(rgb), 'metallic': metal, 'roughness': rough, 'finish': finish, 'emissive': list(emit) if emit else None}
    return m


def keep(o, name, material, file, bevel=0, seg=3, angle=40):
    o.name = name; o.data.materials.clear(); o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    if bevel:
        b = o.modifiers.new('edge', 'BEVEL'); b.width = bevel * MM; b.segments = seg; b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(angle); b.harden_normals = True; b.miter_outer = 'MITER_ARC'
    w = o.modifiers.new('normals', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    PARTS.append((o, file))
    return o


def raw_box(lo, hi):
    lo, hi = Vector(lo), Vector(hi)
    bpy.ops.mesh.primitive_cube_add(size=1, location=((lo + hi) / 2) * MM)
    o = bpy.context.object; o.scale = (hi - lo) * MM
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o


def box(name, lo, hi, material, file, bevel=.05, seg=3):
    return keep(raw_box(lo, hi), name, material, file, bevel, seg)


def cut(o, lo, hi, radius=0):
    c = raw_box(lo, hi)
    if radius:
        b = c.modifiers.new('r', 'BEVEL'); b.width = radius * MM; b.segments = 5; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40)
        bpy.context.view_layer.objects.active = c; bpy.ops.object.modifier_apply(modifier='r')
    m = o.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_move_to_index(modifier='cut', index=0)
    bpy.ops.object.modifier_apply(modifier='cut')
    bpy.data.objects.remove(c, do_unlink=True)


def rod(name, a, b, r, material, file, n=32, bevel=0, dome=False):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r * MM, depth=d.length * MM, location=((a + b) / 2) * MM)
    o = bpy.context.object
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    keep(o, name, material, file, bevel)
    if dome:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=12, radius=r * MM, location=b * MM)
        s = bpy.context.object; s.scale = (.6, 1, 1) if abs(d.normalized().x) > .9 else (1, 1, .6)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        keep(s, name + ' tip', material, file)
    return o


def prism(name, outline, z0, z1, material=None, file=None, bevel=.1, seg=3):
    """an upright prism over an (x, y) outline"""
    n = len(outline)
    verts = [(x * MM, y * MM, z0 * MM) for x, y in outline] + [(x * MM, y * MM, z1 * MM) for x, y in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return keep(o, name, material, file, bevel, seg) if material else o


def rounded(pts, radius, steps=8):
    out, n = [], len(pts)
    for k in range(n):
        p, a, b = Vector(pts[k]), Vector(pts[k - 1]), Vector(pts[(k + 1) % n])
        r = radius[k] if isinstance(radius, (list, tuple)) else radius
        p1, p2 = p + (a - p).normalized() * r, p + (b - p).normalized() * r
        for s in range(steps + 1):
            t = s / steps; u = 1 - t
            q = p1 * (u * u) + p * (2 * u * t) + p2 * (t * t)
            out.append((q.x, q.y))
    return out


housing = mat('MPO receptacle housing', (.035, .037, .042), 0, .46, 'Grain')
latch = mat('MPO latch spring', (.62, .63, .64), 1, .3, 'Brushed')
ferrule = mat('MT ferrule', (.07, .07, .075), 0, .34, 'Grain')
pinSteel = mat('MPO guide pin', (.7, .71, .72), 1, .18, None)
glassDark = mat('MPO fiber end dark', (.02, .02, .025), 0, .08, None)
# The website's colours: light out is cyan, light in is pink, as its fibers and flows are (12/25/2026; they were the
# other way round). The Unreal build's own copy of this script keeps its own.
glassTx = mat('MPO fiber end transmit', (.2, .8, .9), 0, .2, None, (.15, .8, 1))
glassRx = mat('MPO fiber end receive', (.9, .25, .55), 0, .2, None, (1, .2, .55))
bootMat = mat('MPO ribbon boot', (.012, .012, .014), 0, .78, 'Grain')
bezelMat = mat('MPO bezel', (.03, .032, .036), 0, .5, 'Grain')
keyMat = mat('MPO port key', (.02, .42, .25), 0, .5, 'Grain')
fauGlass = mat('Fiber array glass', (.55, .62, .64), 0, .12, None)
fauSeam = mat('Fiber array adhesive', (.32, .3, .2), 0, .35, None)
tabMat = mat('Pull tab moulding', (.85, .6, .06), 0, .52, 'Grain')
# the ribs in a material of their own: a file with one mesh is imported under the file's name, and the take-apart reads
# the group from the mesh's name
tabRib = mat('Pull tab grip', (.85, .6, .06), 0, .52, 'Grain')

B = 'board'
# ---- the two receptacles ----
for k in (0, 1):
    (olo, ohi), (clo, chi) = REC[k][0], REC[k][1]            # the housing's outline and its plug cavity
    flo, fhi = FERR[k]
    yc, zc = (flo.y + fhi.y) / 2, (flo.z + fhi.z) / 2
    s = 1 if yc > 0 else -1
    wall_x = clo.x                                           # the cavity's floor: the back wall's front face
    h = raw_box((olo.x, olo.y, BOARD_TOP), (ohi.x, ohi.y, ohi.z))
    cut(h, (clo.x, clo.y, clo.z), (ohi.x + 1, chi.y, chi.z), .35)                           # plug cavity
    cut(h, (ohi.x - .35, clo.y - .22, clo.z - .22), (ohi.x + 1, chi.y + .22, chi.z + .22), .3)   # lead-in step at the mouth
    key_y = (chi.y, chi.y + .45) if s > 0 else (clo.y - .45, clo.y)
    cut(h, (wall_x + .4, key_y[0], zc - 1.0), (ohi.x + 1, key_y[1], zc + 1.0))              # key slot, outer side wall
    cut(h, (olo.x + 1.2, flo.y - .12, flo.z - .12), (wall_x + 1, fhi.y + .12, fhi.z + .12))  # the ferrule's opening
    for py0, py1 in ((olo.y + .7, yc - .45), (yc + .45, ohi.y - .7)):                        # core-out pockets on top
        cut(h, (olo.x + .7, py0, ohi.z - .3), (wall_x - .5, py1, ohi.z + 1), .25)
    for sx in (olo.x + 2.0, wall_x - 1.2):                                                    # ejector-pin witness marks
        for sy in (olo.y + 1.6, ohi.y - 1.6):
            bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.32 * MM, depth=.12 * MM, location=(sx * MM, sy * MM, (ohi.z - .3) * MM))
            c = bpy.context.object
            m = h.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
            bpy.context.view_layer.objects.active = h; bpy.ops.object.modifier_apply(modifier='cut')
            bpy.data.objects.remove(c, do_unlink=True)
    keep(h, 'MPO receptacle housing', housing, B, .07, 3, 35)
    # a parting rib round the housing where the two mould halves meet, and two side ribs behind the cavity
    box('MPO housing rib', (wall_x - .25, olo.y - .06, BOARD_TOP + .5), (wall_x + .25, ohi.y + .06, ohi.z + .06), housing, B, .04)
    # the ferrule holder's rim on the cavity floor
    rim = raw_box((wall_x, flo.y - .5, flo.z - .5), (wall_x + .45, fhi.y + .5, fhi.z + .5))
    cut(rim, (wall_x - 1, flo.y - .1, flo.z - .1), (wall_x + 1, fhi.y + .1, fhi.z + .1))
    keep(rim, 'MPO ferrule holder', housing, B, .06)
    # latches: sprung hooks on the cavity's top and bottom
    for sz in (-1, 1):
        zw = chi.z if sz > 0 else clo.z
        box('MPO latch arm', (wall_x + .15, yc - 1.15, min(zw - sz * .04, zw - sz * .2)), (ohi.x - .95, yc + 1.15, max(zw - sz * .04, zw - sz * .2)), latch, B, .03)
        box('MPO latch hook', (ohi.x - .95, yc - 1.15, min(zw - sz * .04, zw - sz * .62)), (ohi.x - .5, yc + 1.15, max(zw - sz * .04, zw - sz * .62)), latch, B, .16, 4)
        box('MPO latch root', (wall_x + .02, yc - 1.4, min(zw - sz * .02, zw - sz * .34)), (wall_x + .5, yc + 1.4, max(zw - sz * .02, zw - sz * .34)), latch, B, .04)
    # the MT ferrule, its guide pins and fiber ends
    box('MT ferrule', (flo.x - .2, flo.y, flo.z), (fhi.x, fhi.y, fhi.z), ferrule, B, .09, 3)
    face = fhi.x
    for plo, phi in [b for b in PINS if (b[0].y + b[1].y) * s > 0]:
        pz = (plo.z + phi.z) / 2
        rod('MPO guide pin', (face - 1.0, yc, pz), (face + 1.85, yc, pz), .35, pinSteel, B, 32, 0, True)
        rod('MPO guide pin collar', (face - .02, yc, pz), (face + .06, yc, pz), .46, ferrule, B, 32, .02)
    for group, m in ((DARK, glassDark), (TX, glassTx), (RX, glassRx)):
        for dlo, dhi in [b for b in group if (b[0].y + b[1].y) * s > 0]:
            rod('MPO fiber end', (face - .01, yc, (dlo.z + dhi.z) / 2), (face + .012, yc, (dlo.z + dhi.z) / 2), .0625, m, B, 20)
    # the ribbon's exit on the housing's back: a flange and a short collar fitted round the fibers where they leave (the
    # site fans them out toward the photonic chip within 2 mm of the housing, the transmit and the receive fibers apart,
    # so a long tapering boot has nothing to hold)
    pts = [p for p in fibers_at(olo.x - .6, .62) if p[0] * s > 0]
    y0, y1, z0, z1 = min(p[0] for p in pts), max(p[0] for p in pts), min(p[1] for p in pts), max(p[1] for p in pts)
    box('MPO ribbon boot', (olo.x - .3, y0 - .8, z0 - .8), (olo.x + .3, y1 + .8, z1 + .8), bootMat, B, .1, 3)
    box('MPO ribbon boot', (olo.x - 1.2, y0 - .42, z0 - .42), (olo.x - .2, y1 + .42, z1 + .42), bootMat, B, .3, 5)
    print('MODULE_KIT boot', k, 'y', y0, y1, 'z', z0, z1)

# ---- the bezel ----
bz = raw_box(BEZEL[0], BEZEL[1])
for k in (0, 1):
    clo, chi = REC[k][1]
    cut(bz, (BEZEL[0].x - 1, clo.y - .22, clo.z - .22), (BEZEL[1].x + 1, chi.y + .22, chi.z + .22), .45)
keep(bz, 'MPO bezel', bezelMat, B, .06, 3, 35)
for klo, khi in KEYS:
    box('MPO port key', (BEZEL[1].x - .12, klo.y, klo.z), (BEZEL[1].x + .04, khi.y, khi.z), keyMat, B, .03)

# ---- the fiber array unit at the photonic chip's edge ----
# The site's fibers run into the side of its block. So the block becomes a V-groove base up to the fibers' height
# with a step where they arrive, a lid over them set back from that step, and a bead of adhesive on the step.
_z = []
for _src, _m in (('PART_OPTICAL_ROUTES', '13'), ('PART_OPTICAL_ROUTES', '14')):
    _o = piece(_src, _m)
    _z += [((_o.matrix_world @ v.co) / MM).z for v in _o.data.vertices if FAU[1].x <= ((_o.matrix_world @ v.co) / MM).x <= FAU[1].x + .4]
fz0, fz1 = min(_z), max(_z)
seam = (fz0 + fz1) / 2                                    # the fibers' centre height where they reach the block
box('Fiber array base', FAU[0], (FAU[1].x, FAU[1].y, seam), fauGlass, B, .04)
box('Fiber array lid', (FAU[0].x, FAU[0].y + .1, seam + .012), (FAU[1].x - .4, FAU[1].y - .1, FAU[1].z), fauGlass, B, .04)
box('Fiber array adhesive', (FAU[0].x + .03, FAU[0].y + .14, seam), (FAU[1].x - .42, FAU[1].y - .14, seam + .012), fauSeam, B, 0)
box('Fiber array adhesive', (FAU[1].x - .43, FAU[0].y + .45, fz0 - .1), (FAU[1].x + .14, FAU[1].y - .45, fz1 + .09), fauSeam, B, .1, 4)   # over the step's edge, round the fiber ends
print('MODULE_KIT fiber array: fibers', round(fz0, 3), round(fz1, 3), 'seam', round(seam, 3), 'block', round(FAU[0].z, 3), round(FAU[1].z, 3))

# ---- the pull tab ----
T = 'tab'
tlo = Vector([min(b[0][i] for b in TAB) for i in range(3)]); thi = Vector([max(b[1][i] for b in TAB) for i in range(3)])
bars = sorted(TAB, key=lambda b: b[1].x - b[0].x, reverse=True)
arm_w = bars[0][1].y - bars[0][0].y                      # an arm's width
grip_x0 = min(b[0].x for b in TAB if b[1].y - b[0].y > 2 * arm_w)     # where the cross bar starts
inner = thi.y - arm_w
# a rounded bar with the finger opening cut out of it (one concave outline does not bevel cleanly)
tab = prism('Pull tab moulding', rounded([(tlo.x, -thi.y), (thi.x, -thi.y), (thi.x, thi.y), (tlo.x, thi.y)], [.3, 2.4, 2.4, .3]), tlo.z, thi.z)
hole = prism('hole', rounded([(tlo.x - 3, -inner), (grip_x0, -inner), (grip_x0, inner), (tlo.x - 3, inner)], [.3, 1.2, 1.2, .3]), tlo.z - 1, thi.z + 1)
m = tab.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = hole; m.solver = 'EXACT'
bpy.context.view_layer.objects.active = tab; bpy.ops.object.modifier_apply(modifier='cut')
bpy.data.objects.remove(hole, do_unlink=True)
keep(tab, 'Pull tab moulding', tabMat, T, .28, 4)
for q in range(5):
    x = grip_x0 + .75 + q * .72
    for z0, z1 in ((thi.z - .02, thi.z + .16), (tlo.z - .16, tlo.z + .02)):
        box('Pull tab grip rib', (x, -inner + .6, z0), (x + .32, inner - .6, z1), tabRib, T, .07)
print('MODULE_KIT pull tab', [round(v, 2) for v in (*tlo, *thi)], 'arm', round(arm_w, 2), 'grip from', round(grip_x0, 2))

# ---- apply, join per material and file, write ----
bpy.ops.object.select_all(action='DESELECT')
for o, _ in PARTS:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
OUT.mkdir(parents=True, exist_ok=True)
KIT = {'frame': 'module-parts-v4.glb (metres, the site default exploded placement); place with the transform of the module\'s other HD pieces',
       'pieces': {}, 'looks': LOOKS,
       'hide': ['MPO bezel', 'MPO receptacle 1', 'MPO receptacle 2', 'MPO sleeve 1', 'MPO sleeve 2', 'PART_MPO 02 | Machined edge highlights',
                'PART_MPO 07 | Molded packages', 'PART_MPO 10 | Connector ferrule', 'PART_MPO 13 | TX optical paths', 'PART_MPO 14 | RX optical paths',
                '05_PULL_TAB__12'],
       'groups': {'board': '02', 'tab': '05'}}
# the same list as piece numbers (the "P<part>" at the end of each of the module's mesh names)
KIT['hide_pieces'] = sorted({n.split()[-1] for n, src in SIDE.items() if any(any(x == h or x.startswith(h) for h in KIT['hide']) for x in src)})
JOINED = []
BY = {}
for o, f in PARTS:
    BY.setdefault((f, o.data.materials[0].name), []).append(o)
for file in (B, T):
    made = []
    for (f, mname), objs in sorted(BY.items()):
        if f != file:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        # named as the module's own pieces are, "<material> G<group> P<part>": the level's take-apart reads the group from it
        o.name = o.data.name = f"{mname} G{KIT['groups'][file]} P{70 + len(JOINED) + len(made)}"
        made.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in made:
        o.select_set(True)
    path = OUT / f'module-kit-{file}.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_extras=False)
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in made}
    KIT['pieces'][f'module-kit-{file}'] = {'group': KIT['groups'][file], 'triangles': tris, 'total': sum(tris.values())}
    print('MODULE_KIT wrote', path.name, sum(tris.values()), 'triangles', tris)
    JOINED += made
(OUT / 'kit.json').write_text(json.dumps(KIT, indent=1), encoding='utf-8')

# ---- previews: the kit with the module, and the module as it was ----
if PREVIEW:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('MODULE_KIT gpu', e)
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.03, .03, .035, 1); sc.world = w
    sc.view_settings.view_transform = 'AgX'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.clip_start = .0005; cam.data.lens = 70
    for loc, e, size in (((.09, -.05, .08), .3, .08), ((.07, .06, .06), .12, .1), ((.02, -.04, .1), .2, .12), ((.1, 0, .0), .05, .06)):
        L = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); L.data.energy, L.data.size = e, size
        L.location = loc; L.rotation_euler = (Vector((.055, 0, .022)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(L)
    hidden = [o for o in SOURCE if any(any(s == h or s.startswith(h) for h in KIT['hide']) for s in SIDE.get(o.name, []))]
    cover = [o for o in SOURCE if ' G04 ' in o.name or ' G03 ' in o.name]
    VIEWS = {'front': ((60, 0, 22), (96, -36, 46)), 'port': ((59, 5, 22), (72, 12, 25.5)), 'rear': ((53, 0, 21.5), (30, -24, 40)),
             'fau': ((32.7, 2, 19), (39, -5, 23.5)), 'tab': ((67, 0, 3), (104, -34, 30)), 'face': ((58.6, -5, 22), (66, -6.5, 22.6))}
    for name in OPT.get('views', 'front,port,rear,fau,tab,face').split(','):
        tgt, pos = (Vector(v) * MM for v in VIEWS[name])
        cam.location = pos; cam.rotation_euler = (tgt - pos).to_track_quat('-Z', 'Y').to_euler()
        for state in ('after', 'before'):
            for o in hidden:
                o.hide_render = state == 'after'
            for o in JOINED:
                o.hide_render = state == 'before'
            for o in cover:
                o.hide_render = True
            sc.render.filepath = str(PREVIEW / f'{name}_{state}.png')
            bpy.ops.render.render(write_still=True)
    print('MODULE_KIT previews', PREVIEW)
print('MODULE_KIT done')
