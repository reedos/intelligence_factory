"""Look at the housings of module-housing-kit.py in Blender (Cycles), at the angles of the public drawings and photographs.
blender -b --factory-startup --python-exit-code 1 -P tools/blender/module-housing-render.py -- <kit dir> web|hd <out dir> <module.glb> <coherent.glb, uncompressed>
    [views=...] [samples=48] [scale=1]
The two level files give the boards, ports and pull tabs; their own old housings are hidden. Pictures are for checking only."""
import math, pathlib, re, sys
import bpy
from mathutils import Vector, Matrix

a = sys.argv[sys.argv.index('--') + 1:]
kit, detail, out, files = pathlib.Path(a[0]), a[1], pathlib.Path(a[2]), {'6': a[3], '8': a[4]}
o = dict(q.split('=', 1) for q in a[5:])
out.mkdir(parents=True, exist_ok=True)
scale = float(o.get('scale', 1))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
M = lambda p: Vector((p[0], -p[2], p[1])) * .1                   # mm, y up -> Blender at 100 times life size
SETS = {}
# level -> (what the level file keeps, kit groups and the height each stands at closed and open, in mm)
OLD6 = re.compile(r'^(01_BASE__|04_COVER|05_PULL_TAB__|MPO bezel$|MPO receptacle [12]$|MPO sleeve|PART_MPO (02|07|10|13|14) )')
OLD8 = re.compile(r'base_(shell|edge|dark|seal)|cover_(lid|edge)|05_PULL_TAB')


def load(path):
    had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(path))
    new = [q for q in bpy.data.objects if q not in had]
    for q in new:
        if q.parent is None:
            q.scale = q.scale * 100; q.location = q.location * 100
    return new


def layer(level, name, objs, closed, opened):
    e = bpy.data.objects.new(name, None); S.collection.objects.link(e)
    for q in objs:
        q.parent = e; q.matrix_parent_inverse.identity()
    SETS.setdefault(level, []).append((e, objs, closed, opened))


for level, old in (('6', OLD6), ('8', OLD8)):
    new = load(files[level]); bpy.context.view_layer.update()
    parts = {}
    for q in [q for q in new if q.type == 'MESH']:
        w = q.matrix_world.copy(); q.parent = None; q.matrix_world = w
        lo = min((w @ Vector(c)).z for c in q.bound_box) * 10
        n = re.sub(r'\.\d{3}$', '', q.name)
        if old.search(n):
            bpy.data.objects.remove(q); continue
        if level == '6':
            k = 'tab' if 'ull tab' in n else 'pad' if 'gap pad' in n else 'board'
        else:
            k = 'pad' if 'cover_gap' in n else 'pull' if 'pull_kit' in n else 'board'
        parts.setdefault(k, []).append(q)
    pose = {'6': {'tab': (0, 0), 'pad': (0, 28), 'board': (0, 15)}, '8': {'pad': (-31.7, 0), 'pull': (-31.7, 0), 'board': (-11.9, 0)}}[level]
    for k, L in parts.items():
        layer(level, f'{level} {k}', L, *pose[k])
for g, level, c, op in (('base', '6', 0, 0), ('latch', '6', 0, 0), ('lid', '6', 0, 40), ('flat', 'flat', 0, 0), ('cbase', '8', 0, 0), ('clid', '8', -31.7, 0), ('cboard', '8', -11.9, 0)):
    new = [q for q in load(kit / f'housing-{g}-{detail}.glb') if q.type == 'MESH']
    layer(level, f'kit {g}', new, c, op)
for m in bpy.data.materials:                                     # a hint of the site's own surface
    b = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    if b and m.name.startswith(('Housing', 'Collar', 'Latch', 'DSP')):
        n, l = m.node_tree.nodes, m.node_tree.links
        t, c, u = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeTexCoord'), n.new('ShaderNodeBump')
        t.inputs['Scale'].default_value = 2600; u.inputs['Strength'].default_value = .05; u.inputs['Distance'].default_value = .00005
        l.new(c.outputs['Object'], t.inputs['Vector']); l.new(t.outputs['Fac'], u.inputs['Height']); l.new(u.outputs['Normal'], b.inputs['Normal'])

S.render.engine = 'CYCLES'; S.cycles.samples = int(o.get('samples', 48)); S.cycles.use_denoising = True
S.cycles.device = 'CPU'; S.render.image_settings.file_format = 'PNG'
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices:
        d.use = d.type != 'CPU'
    S.cycles.device = 'GPU'
except Exception as e:
    print('CPU', e)
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True
lights = []


def light(pos, aim, size, watts):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = watts
    q = bpy.data.objects.new('l', d); S.collection.objects.link(q); q.location = M(pos)
    q.rotation_euler = (M(aim) - M(pos)).to_track_quat('-Z', 'Y').to_euler(); q.visible_camera = False; lights.append(q)


def world(v, camera):
    n, l = W.node_tree.nodes, W.node_tree.links; n.clear()
    w, mix, bg, cm, path = (n.new(k) for k in ('ShaderNodeOutputWorld', 'ShaderNodeMixShader', 'ShaderNodeBackground', 'ShaderNodeBackground', 'ShaderNodeLightPath'))
    tc, sep, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB')
    l.new(tc.outputs['Generated'], sep.inputs[0]); l.new(sep.outputs['Z'], ramp.inputs['Fac'])
    ramp.color_ramp.elements[0].color = (v * .4,) * 3 + (1,); ramp.color_ramp.elements[1].color = (v,) * 3 + (1,)
    l.new(ramp.outputs['Color'], bg.inputs['Color']); cm.inputs['Color'].default_value = (camera,) * 3 + (1,)
    l.new(path.outputs['Is Camera Ray'], mix.inputs['Fac']); l.new(bg.outputs[0], mix.inputs[1]); l.new(cm.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], w.inputs[0])


cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam


def shoot(name, pos, aim, size, lens=70, ortho=None, up=(0, 1, 0)):
    cam.location = M(pos); z = -(M(aim) - M(pos)).normalized(); x = M(up).cross(z).normalized()
    cam.rotation_euler = Matrix((x, z.cross(x), z)).transposed().to_euler()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'; cam.data.ortho_scale = (ortho or 100) * .1; cam.data.lens = lens; cam.data.clip_start, cam.data.clip_end = .01, 500
    S.render.resolution_x, S.render.resolution_y = (int(q * scale) for q in size)
    S.render.filepath = str(out / f'{name}.png'); bpy.ops.render.render(write_still=True); print('RENDERED', name)


def show(level, opened=False, only=None):
    for k, L in SETS.items():
        for e, objs, c, op in L:
            e.location = (0, 0, (op if opened else c) * .1)
            for q in objs:
                q.hide_render = k != level or bool(only and not re.search(only, e.name))


def rig(kind, turn=0):
    for q in lights:
        bpy.data.objects.remove(q)
    lights.clear(); S.view_settings.view_transform = 'Standard' if kind != 'stage' else 'AgX'
    if kind == 'draw':
        world(.55, 1); light((60, 260, 160), (0, 0, 0), (12, 12), 900); light((-120, 160, -120), (0, 0, 0), (10, 10), 500); light((40, -260, 60), (0, 0, 0), (12, 12), 900)
    elif kind == 'photo':
        world(.62, 1); light((40, 260, 60), (0, 0, 0), (26, 7), 1700); light((160, 90, 200), (0, 0, 0), (7, 7), 900); light((-180, 100, 120), (0, 0, 0), (6, 9), 700)
    else:
        world(.22, .012); light((-20, 240, -40), (0, 0, 0), (24, 8), 1900); light((120, 120, 220), (0, 0, 0), (10, 6), 420); light((-160, 80, 140), (0, 0, 0), (6, 8), 300)


mid = 4.1
VIEWS = {
    'l6_top': lambda: (rig('draw'), show('6'), shoot('l6_top', (22, 400, 0), (22, 0, 0), (1900, 340), ortho=195, up=(0, 0, -1))),
    'l6_side': lambda: (rig('draw'), show('6'), shoot('l6_side', (22, 6.5, 400), (22, 6.5, 0), (1900, 260), ortho=195)),
    'l6_bottom': lambda: (rig('draw'), show('6'), shoot('l6_bottom', (22, -400, 0), (22, 0, 0), (1900, 340), ortho=195, up=(0, 0, 1))),
    'l6_side_close': lambda: (rig('draw'), show('6'), shoot('l6_side_close', (22, 6.5, 400), (26, 6.5, 0), (1900, 560), ortho=72)),
    'l6_photo': lambda: (rig('photo'), show('6'), shoot('l6_photo', (120, 120, 190), (6, 4, 0), (1600, 1000), lens=62)),
    'l6_rear': lambda: (rig('photo'), show('6'), shoot('l6_rear', (-150, 80, 105), (-28, 5, 0), (1600, 1000), lens=80)),
    'l6_under': lambda: (rig('photo'), show('6'), shoot('l6_under', (60, -140, 170), (6, 4, 0), (1600, 900), lens=62)),
    'l6_nose': lambda: (rig('photo'), show('6'), shoot('l6_nose', (130, 62, 100), (38, 5, 0), (1600, 1000), lens=80)),
    'l6_open': lambda: (rig('stage'), show('6', True), shoot('l6_open', (60, 130, 230), (6, 24, 0), (1600, 1000), lens=62)),
    'l6_base': lambda: (rig('stage'), show('6', True, 'kit base|kit latch|tab'), shoot('l6_base', (50, 150, 170), (6, 3, 0), (1600, 900), lens=62)),
    'flat_photo': lambda: (rig('photo'), show('flat'), shoot('flat_photo', (120, 120, 190), (0, 4, 0), (1600, 1000), lens=62)),
    'l8_photo': lambda: (rig('photo'), show('8'), shoot('l8_photo', (118, 135, 168), (-2, 5, 0), (1600, 1100), lens=62)),
    'l8_side': lambda: (rig('draw'), show('8'), shoot('l8_side', (4, 6.5, 400), (4, 6.5, 0), (1900, 300), ortho=130)),
    'l8_bottom': lambda: (rig('photo'), show('8'), shoot('l8_bottom', (4, -400, 30), (4, 0, 0), (1900, 480), ortho=130, up=(0, 0, 1))),
    'l8_open': lambda: (rig('stage'), show('8', True), shoot('l8_open', (28, 160, 130), (4, 16, 0), (1600, 1100), lens=52)),
    'l8_case': lambda: (rig('stage'), show('8', True, 'kit cbase'), shoot('l8_case', (45, 150, 130), (-3, 2, 0), (1600, 900), lens=62)),
}
for v in (o.get('views') or ','.join(VIEWS)).split(','):
    VIEWS[v]()
print('RENDER_DONE')
