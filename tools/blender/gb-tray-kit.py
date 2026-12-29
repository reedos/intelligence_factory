"""The GB200 and GB300 compute trays' new hardware, the three NVLink switch trays and the trays' closed sides, for the website and the
Unreal build (12/26/2026, close-up findings L3.5, L3.11, L4.6, L4.12). Shapes and places are read off NVIDIA's public figures
(docs.nvidia.com, DGX GB200/GB300 and DGX VR user guides, hardware pages). No picture, logo, wordmark or label of NVIDIA's is copied. What
the figures do not show is plain.

  web   what the page loads: single bevels, plain screws        hd    for Unreal: rounded bevels, hex sockets, more of the small parts

Pieces: gb200, gb300 (the compute tray: base, cold (lifts), front; gb_tray_compute.py), switch-gb200, switch-gb300, switch-rubin (the opened
NVLink switch tray; gb_tray_switch.py), side-* and lid-* (a closed tray's right-hand side and its lid) and, web only, seat-* (the closed trays'
fronts in few triangles; both gb_tray_seat.py). The compute tray's boards, packages, NIC
heads and rear connectors are the tray files' own and stay: tools/gb-tray-merge.mjs puts the two together.
Frame: tray units of 10 cm (x right seen from the front, y up from the tray floor, z toward the front, the origin of src/scenes/nvl-tray-layout.js);
the GLBs are metres, +Y up. The compute tray's numbers come from kits/gb-tray/native.json (node tools/gb-tray-layout.mjs), so the kit, the
flows and the pins agree.

Usage: blender -b --factory-startup --python-exit-code 1 -P tools/blender/gb-tray-kit.py -- web|hd [out_dir] [only=gb200,switch-rubin]
Writes one GLB a piece (hd: one a piece and group) and kit-<detail>.json. Ends with exit code 1 if a solid is open, two materials share a
face, a part floats or the cooling layer meets a fixed part anywhere on its way up. Prints GB_TRAY_DONE."""
import json, pathlib, sys
import bpy
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import hw_solids as hw
from hw_solids import FAIL, PARTS, SOLIDS, STORE
from gb_tray_common import EMISSIVE, HD, HERE, LOOKS, N, piece
import gb_tray_compute, gb_tray_seat, gb_tray_switch

ARGS = sys.argv[sys.argv.index('--') + 1:]
DETAIL = 'hd' if HD else 'web'
OUT = pathlib.Path(next((a for a in ARGS[1:] if '=' not in a), HERE / 'kits/gb-tray')).resolve()
OUT.mkdir(parents=True, exist_ok=True)
ONLY = next((a.split('=')[1].split(',') for a in ARGS[1:] if a.startswith('only=')), None)
PIECES = {**gb_tray_compute.PIECES, **gb_tray_switch.PIECES, **gb_tray_seat.PIECES}
RESTS = {'fan tops', 'fan bracket', 'network cables', 'PCIe cables', 'network cable plugs', 'PCIe cable plugs', '12 V cables', 'management cable'}
DRAW = [n for n in PIECES if not ONLY or n in ONLY]
LAYER = {'base': 'IFX_TRAY_BASE', 'cold': 'IFX_COOLING_LAYER', 'front': 'IFX_FRONT_LAYER'}
WORD = {'base': 'hardware', 'cold': 'cooling', 'front': 'front'}
# hd only: the compute trays' base comes apart further in Unreal (its level 4), one file a piece; the web files are not changed. What stands
# in the I/O bays goes forward with the front, in a file of its own: a closed tray in the rack wears `front` alone.
APART = (('plugs', ('network cable plugs', 'PCIe cable plugs', '12 V cables', 'management cable')), ('io', ('I/O module', 'cage board', 'module board', 'BlueField', 'drive cage', 'drive cable', 'console board', 'front cover')),
         ('cables', ('power cables', 'power cable clips', 'network cables', 'PCIe cables')), ('power', ('power distribution', 'bus converter', 'power input')), ('fans', ('fan tops', 'fan bracket')))
if HD:
    LAYER.update({g: f'IFX_{g.upper()}' for g, _ in APART}); WORD.update({g: g for g, _ in APART})
    _at = hw.at

    def at(group, part):
        name, g = group.split(':')
        home = next((h for h, words in APART if part.startswith(words)), g) if name in ('gb200', 'gb300') and g == 'base' else g
        _at(f'{name}:{home}', part)
    hw.at = at


def picture_uv(name, group, mat):
    """The opened GB200 and GB300 switch trays' green boards carry the coordinates of a picture of the whole tray (tools/switch-board-art.py
    for the site, Tools/blender_hd/gb_switch_board.py in the Unreal repo): u along x -2.2..2.2, v along z -3.85..3.85. A small card that
    stands over a board has a patch of its own, in rows of the picture no board lies in."""
    if mat != 'Tray board green' or name not in SPARE:
        return None
    S = [q[3] for q in SOLIDS if q[0] == f'{name}:{group}' and q[2] == mat]
    lo, hi = np.array([P.reshape(-1, 3).min(0) for P in S]), np.array([P.reshape(-1, 3).max(0) for P in S])
    big, used, shift = sorted(range(len(S)), key=lambda k: -np.prod((hi - lo)[k][[0, 2]])), SPARE[name][0], np.zeros((len(S), 2))
    for i, k in enumerate(big):
        if any((lo[k][[0, 2]] < hi[j][[0, 2]]).all() and (hi[k][[0, 2]] > lo[j][[0, 2]]).all() for j in big[:i]):
            shift[k] = [-2.1 - lo[k][0], used - lo[k][2]]; used += hi[k][2] - lo[k][2] + .05
            assert used < SPARE[name][1], used
    return np.concatenate([(P.reshape(-1, 3)[:, [0, 2]] + d - (-2.2, -3.85)) / (4.4, 7.7) for P, d in zip(S, shift)])


SPARE = {'switch-gb200': (.35, 1.30), 'switch-gb300': (-1.6, .6), 'switch-rubin': (-.3, .6)}


def material(name):
    c, metal, rough, *_ = LOOKS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if name in EMISSIVE:
        b.inputs['Emission Color'].default_value = (*EMISSIVE[name][0], 1); b.inputs['Emission Strength'].default_value = EMISSIVE[name][1]
    m.use_backface_culling = True
    return m


def write():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    old = OUT / f'kit-{DETAIL}.json'
    pieces = json.loads(old.read_text(encoding='utf-8'))['pieces'] if ONLY and old.exists() else {}
    opts = dict(export_format='GLB', export_apply=False, export_yup=True, export_extras=True, export_normals=True, export_texcoords=True, export_animations=False, export_cameras=False, export_lights=False)
    r = lambda v: [round(float(q) / 10, 5) for q in v]
    mats = {}
    for name in DRAW:
        objs, info, files = {}, {}, []
        for (gg, m), (P, Nn) in sorted(STORE.items()):
            p, g = gg.split(':')
            if p != name:
                continue
            if g not in objs:
                node = bpy.data.objects.new(LAYER[g], None); bpy.context.collection.objects.link(node)
                node['ifxLayer'] = 'cooling' if g == 'cold' else g
                objs[g] = [node]; info[g] = {'triangles': 0, 'meshes': {}}
            if m not in mats:
                mats[m] = material(m)
            P, Nn = np.concatenate(P), np.concatenate(Nn)
            q = f'Blender {WORD[g]} kit {m}'
            o = bpy.data.objects.new(q, hw.mesh(q, P, Nn, mats[m], picture_uv(name, g, m))); o.parent = objs[g][0]; o['kit'] = True; o['ifxLayer'] = objs[g][0]['ifxLayer']
            bpy.context.collection.objects.link(o); objs[g].append(o)
            info[g]['meshes'][m] = len(P); info[g]['triangles'] += len(P)
        for g in (objs if HD else ['all']):
            path = OUT / (f'gb-tray-{name}-{g}-hd.glb' if HD else f'gb-tray-{name}-web.glb')
            sel = [o for L in objs.values() for o in L] if g == 'all' else objs[g][1:]
            for o in bpy.data.objects:
                o.select_set(o in sel)
            if HD:                                                                                     # Unreal makes one asset per mesh, named after its look
                for o in sel:
                    o.parent = None; o.name = o.data.name = '#'
                for o in sel:
                    o.name = o.data.name = o.data.materials[0].name
            bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, **opts)
            files.append({'file': path.name, 'group': g, 'bytes': path.stat().st_size, 'triangles': sum(i['triangles'] for i in info.values()) if g == 'all' else info[g]['triangles']})
            if HD:
                for o in sel:
                    o.name = o.data.name = '#done'
        for L in objs.values():
            for o in L:
                bpy.data.objects.remove(o)
        pieces[name] = {'files': files, 'triangles': sum(i['triangles'] for i in info.values()), 'groups': info,
                        'parts': [{'name': k[1], 'group': k[0].split(':')[1], 'triangles': p['triangles'], 'materials': sorted(p['materials']), 'bounds_m': {'lo': r(p['lo']), 'hi': r(p['hi'])}} for k, p in PARTS.items() if k[0].split(':')[0] == name]}
    used = {m for p in pieces.values() for g in p['groups'].values() for m in g['meshes']}
    doc = {'kit': 'gb-tray', 'detail': DETAIL, 'frame': 'metres, +Y up, the tray level\'s own frame: place at the tray root', 'pieces': pieces,
           'looks': {k: {'base_color_linear': list(c), 'metallic': m, 'roughness': q, 'finish': f, 'what': w} for k, (c, m, q, f, w) in LOOKS.items() if k in used}, 'failures': FAIL}
    old.write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8')
    return doc


for name in DRAW:
    piece['name'] = name
    PIECES[name]()
where = lambda P: ' '.join(f'{c}[{a:.3f},{b:.3f}]' for c, a, b in zip('xyz', P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)))
for name in DRAW:
    for area, (a, b, n) in hw.shared_faces(lambda g: g.split(':')[0] == name):
        FAIL.append(f'shared face {area * 100:.2f} cm2 facing {n}: {SOLIDS[a][0]} / {SOLIDS[a][1]} / {SOLIDS[a][2]} {where(SOLIDS[a][3])} and {SOLIDS[b][1]} / {SOLIDS[b][2]} {where(SOLIDS[b][3])}')
    for word, q, n in hw.floating([('seated', {f'{name}:{g}' for g in LAYER}), ('lifted', {f'{name}:cold'})]):
        if n > 40 or q[1] in RESTS or name.startswith(('seat-', 'side-')) and np.ptp(q[3].reshape(-1, 3), axis=0).min() < 1e-6:   # painted patches                                                                    # each board's own cooling, and what rests on the tray files' own parts
            continue
        FAIL.append(f'floating when {word} ({n} solids): {q[0]} / {q[1]} / {q[2]} {where(q[3])}')
    if f'{name}:cold' in {q[0] for q in SOLIDS}:                                                       # the lifting layer has a clear way up: only its hoses' nozzles start inside their couplings
        nozzle = lambda a, b: .13 if a[1].split()[1] == 'hose' and b[1].split()[0] in ('manifold', 'cross') else 0.
        for a, b, lo, hi in hw.lift_overlaps({f'{name}:cold'}, {f'{name}:{g}' for g in LAYER if g != 'cold'}, N['NVL_PLATE_LIFT'], seated=nozzle):
            FAIL.append(f'in the way from {lo:.2f} to {hi:.2f} up: {a[1]} / {a[2]} {where(a[3])} and {b[1]} / {b[2]} {where(b[3])}')
DOC = write()
for f in FAIL:
    print('GB_TRAY_FAIL', f)
print('GB_TRAY', DETAIL, {k: (v['triangles'], [round(f['bytes'] / 1e6, 2) for f in v['files']]) for k, v in DOC['pieces'].items() if k in DRAW})
print('GB_TRAY_DONE' if not FAIL else f'GB_TRAY_FAILURES {len(FAIL)}')
if FAIL:
    raise SystemExit(1)
