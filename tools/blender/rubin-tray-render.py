"""Look at the Vera Rubin tray kit in Blender (Cycles), at the angles of NVIDIA's public figures and the level's own.
blender -b --factory-startup --python-exit-code 1 -P tools/blender/rubin-tray-render.py -- <kit dir> web|hd <out dir>
    [views=front,top,open,close,lift,...] [samples=48] [device=cpu|gpu] [scale=1] [modules=0|1]
Reads the written GLBs, so what is seen is what ships. Pictures are for checking only."""
import json, math, pathlib, sys
import bpy
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
kit, detail, out = pathlib.Path(a[0]), a[1], pathlib.Path(a[2])
o = dict(q.split('=', 1) for q in a[3:])
out.mkdir(parents=True, exist_ok=True)
scale = float(o.get('scale', 1))
doc = json.loads((kit / f'kit-{detail}.json').read_text())
lay = json.loads((kit / 'layout.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
B = lambda p: Vector((p[0], -p[2], p[1]))                      # tray units, y up -> Blender, one unit = 10 cm
root = bpy.data.objects.new('root', None); S.collection.objects.link(root); root.scale = (10, 10, 10)
layers = {}
for f in doc['files']:
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(kit / f['file']))
    new = [q for q in bpy.data.objects if q not in had]
    for q in new:
        if q.type == 'EMPTY' and q.parent is None:
            q.parent = root
    for q in [q for q in new if q.type == 'MESH']:
        g = q.get('ifxLayer') or f['group']
        if q.parent is None:
            q.parent = root
        layers.setdefault(g, []).append(q)
home = {q: q.location.copy() for v in layers.values() for q in v}
SPEC = {k: v for k, v in doc['looks'].items()}
for m in bpy.data.materials:
    b = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    k = SPEC.get(m.name.split('.0')[0])
    if b and k and k['finish'] in ('Peel', 'Grain', 'Blast'):  # a hint of the builds' own surface finish
        n = m.node_tree.nodes; t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = {'Peel': 900, 'Grain': 1500, 'Blast': 2200}[k['finish']]
        c = n.new('ShaderNodeTexCoord'); u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .06; u.inputs['Distance'].default_value = .0004
        l = m.node_tree.links; l.new(c.outputs['Object'], t.inputs['Vector']); l.new(t.outputs['Fac'], u.inputs['Height']); l.new(u.outputs['Normal'], b.inputs['Normal'])

S.render.engine = 'CYCLES'
S.cycles.samples = int(o.get('samples', 48)); S.cycles.use_denoising = True
S.cycles.device = 'CPU'
if o.get('device') == 'gpu':
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices:
        d.use = d.type != 'CPU'
    S.cycles.device = 'GPU'
S.view_settings.view_transform = 'AgX'
S.render.image_settings.file_format = 'PNG'
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True
lights = []


def light(pos, aim, size, watts, tint=(1, 1, 1)):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = watts; d.color = tint
    q = bpy.data.objects.new('l', d); S.collection.objects.link(q); q.location = B(pos)
    q.rotation_euler = (B(aim) - B(pos)).to_track_quat('-Z', 'Y').to_euler(); q.visible_camera = False
    lights.append(q)


def world(v, camera=None):
    n, l = W.node_tree.nodes, W.node_tree.links
    n.clear()
    out_, mix, bg, cam, path = n.new('ShaderNodeOutputWorld'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBackground'), n.new('ShaderNodeBackground'), n.new('ShaderNodeLightPath')
    # a soft gradient, brighter overhead, so satin black shows its shape
    tc, sep, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB')
    l.new(tc.outputs['Generated'], sep.inputs[0]); l.new(sep.outputs['Z'], ramp.inputs['Fac'])
    ramp.color_ramp.elements[0].color = (v * .25,) * 3 + (1,); ramp.color_ramp.elements[1].color = (v,) * 3 + (1,)
    l.new(ramp.outputs['Color'], bg.inputs['Color'])
    cam.inputs['Color'].default_value = (*(camera or (v, v, v)), 1)
    l.new(path.outputs['Is Camera Ray'], mix.inputs['Fac']); l.new(bg.outputs[0], mix.inputs[1]); l.new(cam.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], out_.inputs[0])


cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam


def shoot(name, pos, aim, size, lens=50, ortho=None, up=None):
    cam.location = B(pos)
    v = B(aim) - B(pos)
    q = v.to_track_quat('-Z', 'Y')
    cam.rotation_euler = q.to_euler()
    if up:                                                     # the picture's up, given
        z = -v.normalized(); x = B(up).cross(z).normalized(); y = z.cross(x)
        from mathutils import Matrix
        cam.rotation_euler = Matrix((x, y, z)).transposed().to_euler()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho:
        cam.data.ortho_scale = ortho
    cam.data.lens = lens; cam.data.clip_start, cam.data.clip_end = .01, 400
    S.render.resolution_x, S.render.resolution_y = (int(q * scale) for q in size)
    S.render.filepath = str(out / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)


def pose(lift=0, covers=None, packages=0, front=0, modules=False):
    move = {'cooling': (0, lift, 0), 'covers': (0, lift if covers is None else covers, 0), 'packages': (0, packages, 0), 'front': (0, 0, front), 'modules': (0, 0, front)}
    for g, L in layers.items():
        d = move.get(g, (0, 0, 0))
        for q in L:
            q.location = home[q] + Vector((d[0], -d[2], d[1])) * .1; q.hide_render = g == 'modules' and not modules


def rig(kind):
    for q in lights:
        bpy.data.objects.remove(q)
    lights.clear()
    floor = bpy.data.objects.get('floor')
    if floor:
        bpy.data.objects.remove(floor)
    S.view_settings.exposure = 0
    if kind == 'front':
        world(.30, (1, 1, 1)); light((0, 4, 16), (0, .2, 4.5), (9, 3), 620); light((-7, 1.5, 9), (-1, .2, 4.5), (1.5, 4), 60); light((7, 1.5, 9), (1, .2, 4.5), (1.5, 4), 60); S.view_settings.view_transform = 'Standard'
    elif kind == 'top':
        world(.42, (1, 1, 1)); light((3, 12, -3), (0, 0, 0), (8, 8), 420); light((-6, 7, 6), (0, 0, 0), (3, 6), 160); S.view_settings.view_transform = 'Standard'
    else:
        world(.13, (.010, .012, .016)); S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .45
        light((-5, 9, 1), (0, 0, -.5), (2.2, 11), 620); light((6, 5, 7), (0, .2, 2), (3, 2), 330); light((3, 7, -9), (0, 0, -2), (8, 1.2), 620); light((0, 1.6, 13), (0, .2, 4.5), (8, 1.0), 170)
        me = bpy.data.meshes.new('floor'); me.from_pydata([(-60, -60, -.002), (60, -60, -.002), (60, 60, -.002), (-60, 60, -.002)], [], [(0, 1, 2, 3)])
        f = bpy.data.objects.new('floor', me); S.collection.objects.link(f)
        m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.022, .024, .028, 1); b.inputs['Roughness'].default_value = .42; me.materials.append(m)


# the figures' own framing: front px 0..1600 x 0..155 at 312 px a unit; top px 320..1540 x 150..840 at 131.6 px a unit
Zp, Xp = (lambda px: -4.5 + (px - 333) / 126.9), (lambda py: (496.5 - py) / 131.6)
VIEWS = {
    'front': lambda: (rig('front'), pose(), shoot('front', (0, .217, 60), (0, .217, 0), (2400, 233), ortho=1600 / 312)),
    'front_p': lambda: (rig('front'), pose(), shoot('front_p', (0, .55, 17), (0, .215, 4.5), (2400, 260), lens=87)),
    'top': lambda: (rig('top'), pose(), shoot('top', (Xp(495), 40, Zp(930)), (Xp(495), 0, Zp(930)), (1900, 1040), ortho=(1540 - 320) / 126.9, up=(1, 0, 0))),
    'closed_angle': lambda: (rig('front'), pose(), shoot('closed_angle', (-7.0, 6.4, 16.2), (.05, .1, .75), (1500, 800), lens=74)),
    'open': lambda: (rig('stage'), pose(), shoot('open', (5.4, 6.2, 9.6), (.15, 0, .15), (1600, 960), lens=38)),
    'open_l': lambda: (rig('stage'), pose(), shoot('open_l', (-4.6, 3.9, 8.8), (0, .1, .9), (1600, 960), lens=42)),
    'close': lambda: (rig('stage'), pose(), shoot('close', (-2.0, 1.45, 7.6), (-.45, .16, 4.35), (1600, 900), lens=48)),
    'close_r': lambda: (rig('stage'), pose(), shoot('close_r', (2.9, 1.0, 6.4), (1.75, .2, 4.45), (1600, 900), lens=50)),
    'modules': lambda: (rig('stage'), pose(modules=True), shoot('modules', (2.6, 1.0, 6.6), (1.4, .2, 4.45), (1600, 900), lens=50)),
    'lift': lambda: (rig('stage'), pose(1.5), shoot('lift', (5.4, 4.6, 8.0), (0, .7, -.1), (1600, 960), lens=40)),
    'boards': lambda: (rig('stage'), pose(40), shoot('boards', (3.6, 5.6, 6.0), (0, 0, -.2), (1600, 960), lens=40)),
    'rear': lambda: (rig('stage'), pose(), shoot('rear', (3.6, 2.6, -8.6), (.2, .15, -2.9), (1600, 900), lens=45)),
    'mid': lambda: (rig('stage'), pose(), shoot('mid', (2.4, 2.5, 3.2), (.75, .25, .2), (1600, 900), lens=42)),
    'gpus': lambda: (rig('stage'), pose(), shoot('gpus', (2.2, 1.9, -.6), (.9, .3, -2.6), (1600, 900), lens=45)),
    'smm': lambda: (rig('stage'), pose(), shoot('smm', (1.2, 1.6, 4.6), (.35, .25, 3.3), (1600, 900), lens=42)),
}
for i, (k, layer) in enumerate((q, m) for m in ('power', 'data', 'heat') for q in (lay['pins'][m] if any(v.startswith('pin') for v in o.get('views', '').split(',')) else ())):
    spec = lay['pins'][layer][k]
    if isinstance(spec, str):
        continue
    def f(k=k, spec=spec):
        rig('stage'); pose(.8 if spec['coolingLayer'] == 'lifted' else 0, covers=.8 if spec['covers'] == 'lifted' else 0)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.018, location=B(spec['pos'])); s = bpy.context.object
        m = bpy.data.materials.new('pin'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (.1, 1, .5, 1); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 3; s.data.materials.append(m)
        shoot(f'pin_{k}', spec['view']['pos'], spec['view']['target'], (960, 560), lens=36)
        bpy.data.objects.remove(s)
    VIEWS[f'pin_{k}'] = f
names = [v for v in o.get('views', 'front,top,open,close,lift').split(',') if v != 'pins'] + ([k for k in VIEWS if k.startswith('pin_')] if 'pins' in o.get('views', '').split(',') else [])


def routes(layer):
    """the layout's flow routes as thin glowing tubes, to see that they lie where they should"""
    made = []
    tint = {'cool': (.05, .3, 1), 'warm': (1, .12, .05), 'hot': (1, .3, .02), 'dc': (.2, .8, 1), 'bus12': (.3, 1, .6), 'core': (1, .9, .3), 'nvl': (.4, 1, .1), 'c2c': (1, .3, .9), 'pcie': (.2, .7, 1), 'serdes': (1, .7, .1)}
    for k, r in lay['flows'].items():
        if r['layer'] != layer:
            continue
        c = bpy.data.curves.new(k, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .014; s = c.splines.new('POLY'); s.points.add(len(r['pts']) - 1)
        for q, p in zip(s.points, r['pts']):
            q.co = (*B(p), 1)
        m = bpy.data.materials.get('flow ' + r['cls']) or bpy.data.materials.new('flow ' + r['cls']); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*tint[r['cls']], 1); b.inputs['Emission Strength'].default_value = 2.5; c.materials.append(m)
        q = bpy.data.objects.new(k, c); S.collection.objects.link(q); made.append(q)
    return made


for layer in ('power', 'data', 'heat'):
    def f(layer=layer):
        rig('stage'); pose(0 if layer == 'heat' else 40); made = routes(layer)
        shoot(f'flow_{layer}', (2.6, 8.5, 5.4), (0, 0, -.1), (1600, 960), lens=42)
        for q in made:
            bpy.data.objects.remove(q)
    VIEWS[f'flow_{layer}'] = f
for v in names:
    if v:
        VIEWS[v]()
print('RENDER_DONE')
