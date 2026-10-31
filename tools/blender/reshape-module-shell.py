"""Re-shape the pluggable module's OSFP shell to the published drawings (hardware audit, 10/30/2026).

Run ONCE on the GLB that add-lane-cells.py exported (main at 3ef8bef). It stretches the front of the module, so it is
not idempotent; it refuses to run on a GLB that already carries its revision mark:
  blender --background --factory-startup --python tools/blender/reshape-module-shell.py
Outputs: public/models/osfp-module-runtime.glb (in place, uncompressed: compress-models.mjs keeps it as authored) and
tools/blender/osfp-module-complete.blend. Then rebuild the coherent shell (build-links.py), which imports this cover.

What changes (sources in research/hardware-audit-fixes-2026-10-30-optics.md; ids in src/sources.js):
- Length. NVIDIA's finned twin-port drawings give 115.11 mm (MMS4X00-NM, Option 2; nvidia-mms4x00-nm-specs) and
  116.0 +/- 0.3 mm (MMS4A00 Options 2/3; nvidia-mms4a00-datasheet), inside the OSFP MSA's 116.40 mm Type 2 maximum
  (osfp-msa Fig. 3-3: a Type 2 module adds up to 16 mm in front of the cage). The site drew 107.8 mm with the paddle
  card 7 mm bare behind a 100.8 mm housing. Now: 116.0 mm from the card end to the nose. The rear housing reaches the
  card end, as in the MSA's back-of-module drawings (Figs. 3-8, 3-9, 3-18): the heat sink runs back over the card
  as a top guard with a 2.0 mm lead-in slope (Fig. 3-8), the floor runs under it as a thin sled, and the full-height
  side walls still end where they did. The front grows 8.2 mm: the fibers between the photonic chip and the MPO
  receptacles stretch, and everything ahead of them (receptacles, board end, nose, label, pull tab) moves forward.
- Fins. OSFP MSA rev 5.22 sec. 3.4, Fig. 3-20 (open-top heat sink, "Heat sink fin pitch"): 6 fins 1.00 mm thick on
  a 2.90 mm pitch (5 x 2.90, the outer fin centres 7.25 mm either side of the centreline), between 1.64 mm side
  walls, all eight blades 13.00 mm tall, slots (3.80) mm deep (a reference dimension: the MSA lets the height
  differ). The site cut 16 fins 0.5 mm thick at 1.3 mm. The fin field runs from the card end to the saddle.
- Saddle and nose, scaled from NVIDIA's MMS4X00-NM/MMS4A00 side views (not dimensioned, so representative): the
  saddle 12.5 mm long and 3.6 mm deep (was 9.2 and 4.0), the full-height nose 22.0 mm (was 18.8).
- A flat-top cover for the NIC side ('04_COVER_FLAT'), drawn at the NIC length: NVIDIA's flat-top twin-port drawing
  (MMS4X00-NM, flat-top Option 1; nvidia-mms4x00-nm-specs) gives a 107.80 mm body 9.50 mm tall with a raised nose
  12.77 mm tall, the MSA's riding-heat-sink height (osfp-msa sec. 12, OSFP-RHS 9.5 mm); NVIDIA's single-port flat-top
  (MMA4Z00-NS400 datasheet p. 15) is 107.75 x 22.58 x 9.50 mm. The runtime (side-module-blender.js, module-shell.js)
  shows this cover on the NIC side and takes the front stretch back out (metadata 'shell.lengthMap').
- Forward stop (10/31/2026; research note, "Copper heads as twin-port OSFP"). The forward stop is the rear face of the
  bottom case's two side walls (osfp-msa sec. 3.2, Fig. 3-10, datum B). Fig. 3-8 puts it 9.62 +/- 0.10 mm ahead of the
  back of the module, with the top guard reaching 10.61 mm and the card (9.80) mm behind it, and NVIDIA's finned
  twin-port top view dimensions the same 9.62 +/- 0.10 mm (nvidia-mms4x00-nm-specs). The walls ended 7.0 mm ahead of
  the card end; they now end 9.62 mm ahead of it. Behind the stop only the top guard and the bottom sled remain, as
  in Figs. 3-8 and 3-9: the cover's skirt band ends at the stop, and the guard's underside rises to 8.20 mm (Fig. 3-8,
  8.20 +0/-1.00 above datum C) so the connector's keep-out (Fig. 3-9: 6.60 mm min. above a 1.20 mm max. sled) is
  clear. The NIC side's flat top is NVIDIA's flat-top twin-port, an OSFP-RHS, whose forward stop sits 5.7 mm nearer
  the back (osfp-msa sec. 12.2 and Fig. 12-6; NVIDIA's flat-top drawing gives 50.29 mm from its stop to the same
  latch feature the finned drawing puts 44.59 mm from its own): 3.92 mm. The flat cover's skirt and guard follow
  that stop here; module-shell.js moves the shared base's wall faces to it at runtime (metadata 'shell.forwardStop').
Every board route, anchor and contact in the 'ifx' metadata moves with the geometry, so side-module-blender.js's
flows stay on their conductors. Electrical interface unchanged: contacts, pad pitch, MPO pitch and channel map.
"""
import bpy, bmesh, json, math, struct
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / 'public/models/osfp-module-runtime.glb'
REVISION = 'hardware-audit-2026-10-30'
raw = TARGET.read_bytes(); size = struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:20 + size])
meta = next(json.loads(n['extras']['ifx']) for n in doc['nodes'] if n.get('extras', {}).get('ifx'))
if meta.get('shell', {}).get('revision') == REVISION:
    raise SystemExit('reshape-module-shell.py already ran on this GLB (it is not idempotent); start from git 3ef8bef.')

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(TARGET))
root = bpy.data.objects['IFX_OSFP']
M = {int(m.name.split(' | ')[0]): m for m in bpy.data.materials if ' | ' in m.name and m.name.split(' | ')[0].isdigit()}

def B(p):  # glTF metres -> Blender metres
    return Vector((p[0], -p[2], p[1]))
def G(v):  # Blender metres -> glTF metres
    return (v.x, v.z, -v.y)
def under(o, name):
    p = o.parent
    while p:
        if p.name == name: return True
        p = p.parent
    return False

# ---- 1. The front stretch: one map for every board, base, thermal and pull-tab vertex and every metadata point ----
# Identity behind A, +D ahead of B, linear between. Nothing rigid has a vertex between A and B: only the fiber
# bundle (an S-curve between the photonic chip at 33.4 mm and the ferrules at 47.0 mm), the board laminate, the
# base's floor, walls and lip, and long rails cross the zone, and those stretch.
A, BZ, D = .0396, .0429, .0082
def fwd(x):
    if x <= A: return x
    if x >= BZ: return x + D
    return A + (x - A) * (BZ - A + D) / (BZ - A)
SWITCH_LEN, NIC_LEN = .1160, .1078
REAR = -.0539                          # the paddle card's end, now also the housing's rear end
moved = set()
for o in bpy.data.objects:
    if o.type != 'MESH' or o.name.startswith('04_COVER') or under(o, '04_COVER'): continue
    if o.data.users > 1: o.data = o.data.copy()
    if o.data.name in moved: continue
    mw = o.matrix_world; inv = mw.inverted()
    for v in o.data.vertices:
        g = list(G(mw @ v.co)); g[0] = fwd(g[0]); v.co = inv @ B(g)
    o.data.update(); moved.add(o.data.name)

def walk_points(node):
    if isinstance(node, dict):
        for k, v in node.items():
            if k == 'position' and isinstance(v, list) and len(v) == 3: v[0] = fwd(v[0])
            elif k == 'points': [p.__setitem__(0, fwd(p[0])) for p in v]
            else: walk_points(v)
    elif isinstance(node, list):
        for v in node: walk_points(v)
walk_points(meta['routes']); walk_points(meta['anchors']); walk_points(meta['contacts'])
for anchors in meta['analogAnchors']:
    for p in anchors.values(): p[0] = fwd(p[0])

# ---- 2. The floor runs back under the card as the bottom sled (OSFP MSA Figs. 3-8, 3-9); the full-height walls
# keep their forward-stop end. The floor is the base mesh's one full-width slab, found by welded connectivity.
def components(o):
    bm = bmesh.new(); bm.from_mesh(o.data); mw = o.matrix_world
    key = lambda v: tuple(round(c, 7) for c in G(mw @ v.co))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-7)
    seen, out = set(), []
    for v in bm.verts:
        if v.index in seen: continue
        stack, comp = [v], []; seen.add(v.index)
        while stack:
            a = stack.pop(); comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen: seen.add(b.index); stack.append(b)
        out.append({key(v) for v in comp})
    bm.free(); return out
base = bpy.data.objects['01_BASE__01']
floor = next(c for c in components(base) if max(p[1] for p in c) < .00115 and max(p[0] for p in c) - min(p[0] for p in c) > .09)
mw = base.matrix_world; inv = mw.inverted()
for v in base.data.vertices:
    g = list(G(mw @ v.co))
    if tuple(round(c, 7) for c in g) in floor and g[0] < -.0464: g[0] -= .0070; v.co = inv @ B(g)
base.data.update()

# ---- 2b. The forward stop (10/31/2026): the walls' rear faces, 7.0 mm ahead of the card end in the GLB at 3ef8bef,
# move to 9.62 mm (osfp-msa Fig. 3-8; nvidia-mms4x00-nm-specs, finned top view). Nothing else of the base lies between
# them and the bosses 13 mm ahead, so the rear faces (and the machined rail along the walls' inner foot, which started
# 1.9 mm ahead of them) are the only vertices moved. The flat top's (OSFP-RHS) stop is recorded for the runtime.
OLD_STOP = -.0469                       # the walls' rear face in the 3ef8bef GLB (bevel runs 0.18 mm forward of it)
STOP_SW, STOP_NIC, GUARD = REAR + .00962, REAR + .00962 - .0057, .0082
for v in base.data.vertices:
    g = list(G(mw @ v.co))
    if tuple(round(c, 7) for c in g) not in floor and OLD_STOP - .0001 < g[0] < OLD_STOP + .0004 and g[1] > .0004:
        g[0] += STOP_SW - OLD_STOP; v.co = inv @ B(g)
base.data.update()
rail = bpy.data.objects['01_BASE__02']
mwr = rail.matrix_world; invr = mwr.inverted()
for v in rail.data.vertices:
    g = list(G(mwr @ v.co))
    if g[0] < STOP_SW: g[0] += STOP_SW + .0001 - (-.0450); v.co = invr @ B(g)
rail.data.update()

# ---- helpers (as convert-module-twin.py) ----
def mesh_obj(name, verts, faces, mat, parent, recalc=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(B(v)) for v in verts], [], faces); me.update()
    if recalc: bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.parent = parent; o.data.materials.append(mat); o['authoredStatic'] = True
    return o
def extrude_profile(name, profile, z0, z1, mat, parent):
    n = len(profile); verts = [(x, y, z0) for x, y in profile] + [(x, y, z1) for x, y in profile]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    return mesh_obj(name, verts, faces, mat, parent)
def box(name, p, d, m, parent):
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(p)); o = bpy.context.object; o.name = name
    o.dimensions = (d[0], d[2], d[1]); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(m); world = o.matrix_world.copy(); o.parent = parent; o.matrix_world = world; o['authoredStatic'] = True
    return o
def cut(target, center, dims, mat):
    c = box('Temporary cut', center, dims, mat, target.parent)
    bpy.context.view_layer.objects.active = target
    mod = target.modifiers.new('cut', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = c; mod.solver = 'EXACT'
    bpy.ops.object.modifier_apply(modifier=mod.name); bpy.data.objects.remove(c, do_unlink=True)
def bevel(o, width, segments=2):
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new('Manufactured edge radius', 'BEVEL'); mod.width = width; mod.segments = segments; mod.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier=mod.name)
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = bpy.context.object; o.name = name; o['authoredStatic'] = True; return o
def remap_x(o, fn):
    mw = o.matrix_world; inv = mw.inverted()
    for v in o.data.vertices:
        g = list(G(mw @ v.co)); g[0] = fn(g[0]); v.co = inv @ B(g)
    o.data.update()

# ---- 3. The finned switch cover, rebuilt ----
TOP, HALF = .0130, .01129
FLOOR = TOP - .0038                    # slot floor: the (3.80) mm reference slot depth, Fig. 3-20
PLATE = .0063                          # the cover's underside, unchanged
WALL = .00164; FIN = .0010; FIN_C = [-.00725, -.00435, -.00145, .00145, .00435, .00725]
LEAD_X, LEAD_DROP = .0096, .0020       # rear lead-in: the top falls 2.0 mm over the last 9.6 mm (Fig. 3-8; NVIDIA side view)
OLD_NOSE_START, NOSE_START = .0259, .0276
SADDLE_END, NOSE_END, SADDLE_DEPTH = .0401, .0621, .0036
cover = bpy.data.objects['04_COVER']
for o in [c for c in cover.children if c.type == 'MESH']:
    if o.name.startswith('04_COVER 01') or o.name.startswith('04_COVER optical nose'): bpy.data.objects.remove(o, do_unlink=True)
skirt = next(c for c in cover.children if c.type == 'MESH' and M[2] in list(c.data.materials))
label = next(c for c in cover.children if c.type == 'MESH' and M[17] in list(c.data.materials))
flat_skirt = skirt.copy(); flat_skirt.data = skirt.data.copy(); bpy.context.collection.objects.link(flat_skirt)
flat_label = label.copy(); flat_label.data = label.data.copy(); bpy.context.collection.objects.link(flat_label)
# the skirt band sits on the walls, so it ends at the forward stop like them (it ran back to the card end)
remap_x(skirt, lambda x: x + STOP_SW - OLD_STOP if x < -.0464 else x + (NOSE_START - OLD_NOSE_START) if x > .0255 else x)
OLD_LABEL_C, LABEL_C = .0445, (SADDLE_END + NOSE_END) / 2
remap_x(label, lambda x: x + LABEL_C - OLD_LABEL_C)
FRONT = NOSE_START + .0003             # blades end inside the saddle's rear face
blades = []
def blade(name, z0, z1, bottom):
    # behind the forward stop the guard's underside is at GUARD (Fig. 3-8), clear of the connector (Fig. 3-9)
    under = [(REAR, GUARD), (STOP_SW, GUARD), (STOP_SW, bottom)] if bottom < GUARD else [(REAR, bottom)]
    prof = under + [(FRONT, bottom), (FRONT, TOP), (REAR + LEAD_X, TOP), (REAR, TOP - LEAD_DROP)]
    o = extrude_profile(name, prof, z0, z1, M[1], cover); bevel(o, .00015, 2); blades.append(o)
for s in [-1, 1]:
    lo, hi = sorted([s * (HALF - WALL), s * HALF]); blade('Heat sink side wall', lo, hi, PLATE)
for c in FIN_C: blade('Heat sink fin', c - FIN / 2, c + FIN / 2, FLOOR - .0001)
plate = extrude_profile('Heat sink base', [(REAR, GUARD), (STOP_SW, GUARD), (STOP_SW, PLATE), (FRONT, PLATE), (FRONT, FLOOR), (REAR, FLOOR)], -(HALF - WALL) - .00001, HALF - WALL + .00001, M[1], cover)
bevel(plate, .0001, 1); blades.append(plate)
join(blades, '04_COVER 01 | Satin nickel aluminium')
# Optical nose (as convert-module-twin.py), re-proportioned: a longer saddle and nose.
profile = [(NOSE_END, .00535), (NOSE_START, .00535), (NOSE_START, TOP - .00005)]
for k in range(1, 24):
    s_ = k / 24; x = NOSE_START + (SADDLE_END - NOSE_START) * s_; profile.append((x, TOP - SADDLE_DEPTH * (1 - (2 * s_ - 1) ** 2) ** 1.4))
profile += [(SADDLE_END, TOP), (NOSE_END - .0004, TOP), (NOSE_END, TOP - .0004)]
nose = extrude_profile('04_COVER optical nose', profile, -HALF, HALF, M[1], cover)
cut(nose, (LABEL_C, TOP, 0), (.0164, .0003, .0134), M[4])                       # label recess, 0.15 mm deep
cut(nose, ((SADDLE_END + .0005 + NOSE_END + .0021) / 2, .0085, 0), (NOSE_END + .0021 - SADDLE_END - .0005, .0066, 2 * (HALF - .0007)), M[4])
bevel(nose, .00022)

# ---- 4. The NIC side's flat-top cover, at the NIC length (the runtime takes the front stretch out for it) ----
flat = bpy.data.objects.new('04_COVER_FLAT', None); bpy.context.collection.objects.link(flat); flat.parent = root
flat['role'] = 'assembly'; flat['representative'] = True
FLAT_TOP, FLAT_NOSE = .0095, .01277
R1, R2, R3, R4 = .0318, .0341, .0398, .0410     # two-step ramp up to the raised nose, scaled from NVIDIA's side view
NIC_FRONT = REAR + NIC_LEN
# behind the OSFP-RHS forward stop (3.92 mm from the back) the guard's underside clears the connector, as on the switch side
prof = [(REAR, GUARD), (REAR, FLAT_TOP - .0008), (REAR + .0015, FLAT_TOP), (R1, FLAT_TOP), (R2, FLAT_TOP + .0010), (R3, FLAT_TOP + .0010),
        (R4, FLAT_NOSE), (NIC_FRONT - .0004, FLAT_NOSE), (NIC_FRONT, FLAT_NOSE - .0004), (NIC_FRONT, .00535), (R1, .00535), (R1, PLATE),
        (STOP_NIC, PLATE), (STOP_NIC, GUARD)]
lid = extrude_profile('04_COVER_FLAT 01 | Satin nickel aluminium', prof, -HALF, HALF, M[1], flat)
FLAT_LABEL_C = .0222
cut(lid, (FLAT_LABEL_C, FLAT_TOP, 0), (.0164, .0003, .0134), M[1])
cut(lid, ((.0345 + NIC_FRONT + .0021) / 2, .0071, 0), (NIC_FRONT + .0021 - .0345, .0038, 2 * (HALF - .0007)), M[1])
cut(lid, ((.0415 + NIC_FRONT + .0021) / 2, .0085, 0), (NIC_FRONT + .0021 - .0415, .0066, 2 * (HALF - .0007)), M[1])
bevel(lid, .00022)
flat_skirt.parent = flat; flat_skirt.name = '04_COVER_FLAT hood skirt'
remap_x(flat_skirt, lambda x: x + STOP_NIC - OLD_STOP if x < -.0464 else x + (R1 + .0006 - OLD_NOSE_START) if x > .0255 else x)
flat_label.parent = flat; flat_label.name = '04_COVER_FLAT label'
mw = flat_label.matrix_world; inv = mw.inverted()
for v in flat_label.data.vertices:
    g = list(G(mw @ v.co)); g[0] += FLAT_LABEL_C - OLD_LABEL_C; g[1] += FLAT_TOP - TOP; v.co = inv @ B(g)
flat_label.data.update()

# ---- 5. Metadata ----
meta['shell'] = {
    'revision': REVISION,
    'switch': {'cover': '04_COVER', 'lengthMm': 116.0, 'heightMm': 13.0, 'fins': 6, 'finMm': 1.0, 'pitchMm': 2.9, 'wallMm': 1.64, 'slotDepthMm': 3.8,
               'source': 'OSFP MSA rev 5.22 Fig. 3-20; NVIDIA MMS4A00 116.0 mm, MMS4X00-NM 115.11 mm'},
    'nic': {'cover': '04_COVER_FLAT', 'lengthMm': 107.8, 'heightMm': 9.5, 'noseHeightMm': 12.77,
            'source': 'NVIDIA MMS4X00-NM flat-top drawing 107.80 x 9.50 mm, nose 12.77 mm; OSFP-RHS 9.5 mm (MSA sec. 12)'},
    # x' = x behind a, x + d ahead of b, linear between (glTF metres). The GLB is authored at the switch length; the
    # NIC side applies the inverse to the base, board, thermal and pull tab and shows the flat cover.
    'lengthMap': {'a': A, 'b': BZ, 'd': D},
    # The forward stop (datum B), the walls' rear faces, from the back of the module: the switch side's standard OSFP
    # (osfp-msa Fig. 3-8; NVIDIA finned drawing) and the NIC side's OSFP-RHS (sec. 12.2, 5.7 mm nearer the back). The
    # base is authored at the switch stop; the runtime moves every base vertex in 'band' (glTF metres) by nic - switch.
    # Behind the stop the guard's underside is at guardMm (Fig. 3-8, 8.20 +0/-1.00).
    'forwardStop': {'switchMm': 9.62, 'nicMm': 3.92, 'guardMm': 8.2, 'band': [round(STOP_SW - .0001, 6), round(STOP_SW + .0004, 6)],
                    'source': 'OSFP MSA rev 5.22 Figs. 3-8, 3-10, 12-6; NVIDIA MMS4X00-NM finned 9.62 +/- 0.10 mm, flat-top 50.29 vs 44.59 mm'},
}
root['ifx'] = json.dumps(meta, separators=(',', ':')); root['authoredStatic'] = True
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'tools/blender/osfp-module-complete.blend'))
staged = TARGET.with_name(TARGET.stem + '.staged.glb')
bpy.ops.export_scene.gltf(filepath=str(staged), export_format='GLB', export_yup=True, export_extras=True, export_cameras=False, export_lights=False)
staged.replace(TARGET)
print('RESHAPED MODULE SHELL', TARGET.stat().st_size)
