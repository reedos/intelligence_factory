"""Look at the GB trays and the switch trays in Blender (Cycles), at the angles of NVIDIA's public figures and the website's own.
blender -b --factory-startup --python-exit-code 1 -P tools/blender/gb-tray-render.py -- <file.glb> <out dir> [views=top,front,...]
    [samples=48] [scale=1] [prefix=] [lift=1.5] [drop=regex of node names left out]
The file must not be compressed: a kit's own GLB, or a tray written by tools/gb-tray-merge.mjs plain=<folder>. For checking only."""
import json, math, pathlib, re, sys
import bpy
from mathutils import Matrix, Vector

a = sys.argv[sys.argv.index('--') + 1:]
src, out = pathlib.Path(a[0]), pathlib.Path(a[1])
o = dict(q.split('=', 1) for q in a[2:])
out.mkdir(parents=True, exist_ok=True)
scale = float(o.get('scale', 1))
LOOKS = {}
for k in ('rubin-tray', 'gb-tray'):
    LOOKS.update(json.loads((pathlib.Path(__file__).resolve().parent / f'kits/{k}/kit-web.json').read_text(encoding='utf-8'))['looks'])
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
B = lambda p: Vector((p[0], -p[2], p[1]))                      # tray units, y up -> Blender, one unit = 10 cm
root = bpy.data.objects.new('root', None); S.collection.objects.link(root)
bpy.ops.import_scene.gltf(filepath=str(src))
for q in list(bpy.data.objects):
    if q is not root and q.parent is None:
        q.parent = root
    if o.get('drop') and re.search(o['drop'], q.name):
        q.hide_render = True
root.scale = (10, 10, 10)
cool = [q for q in bpy.data.objects if q.name.startswith('IFX_COOLING_LAYER')]
home = {q: q.location.copy() for q in cool}
for m in bpy.data.materials:
    b = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    k = LOOKS.get(m.name.split('.0')[0])
    if b and k and k['finish'] in ('Peel', 'Grain', 'Blast'):  # a hint of the builds' own surface finish
        n = m.node_tree.nodes; t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = {'Peel': 900, 'Grain': 1500, 'Blast': 2200}[k['finish']]
        c = n.new('ShaderNodeTexCoord'); u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .06; u.inputs['Distance'].default_value = .0004
        l = m.node_tree.links; l.new(c.outputs['Object'], t.inputs['Vector']); l.new(t.outputs['Fac'], u.inputs['Height']); l.new(u.outputs['Normal'], b.inputs['Normal'])
S.render.engine = 'CYCLES'
S.cycles.samples = int(o.get('samples', 48)); S.cycles.use_denoising = True; S.cycles.device = 'GPU'
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices:
    d.use = d.type != 'CPU'
S.render.image_settings.file_format = 'PNG'
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True
lights = []
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam


def light(pos, aim, size, watts):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = watts
    q = bpy.data.objects.new('l', d); S.collection.objects.link(q); q.location = B(pos)
    q.rotation_euler = (B(aim) - B(pos)).to_track_quat('-Z', 'Y').to_euler(); q.visible_camera = False
    lights.append(q)


def world(v, camera):
    n, l = W.node_tree.nodes, W.node_tree.links
    n.clear()
    end, mix, bg, back, path = n.new('ShaderNodeOutputWorld'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBackground'), n.new('ShaderNodeBackground'), n.new('ShaderNodeLightPath')
    tc, sep, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB')
    l.new(tc.outputs['Generated'], sep.inputs[0]); l.new(sep.outputs['Z'], ramp.inputs['Fac'])
    ramp.color_ramp.elements[0].color = (v * .25,) * 3 + (1,); ramp.color_ramp.elements[1].color = (v,) * 3 + (1,)
    l.new(ramp.outputs['Color'], bg.inputs['Color'])
    back.inputs['Color'].default_value = (*camera, 1)
    l.new(path.outputs['Is Camera Ray'], mix.inputs['Fac']); l.new(bg.outputs[0], mix.inputs[1]); l.new(back.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], end.inputs[0])


def shoot(name, pos, aim, size, lens=50, ortho=None, up=None):
    cam.location = B(pos)
    v = B(aim) - B(pos)
    cam.rotation_euler = v.to_track_quat('-Z', 'Y').to_euler()
    if up:                                                     # the picture's up, given
        z = -v.normalized(); x = B(up).cross(z).normalized(); y = z.cross(x)
        cam.rotation_euler = Matrix((x, y, z)).transposed().to_euler()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho:
        cam.data.ortho_scale = ortho
    cam.data.lens = lens; cam.data.clip_start, cam.data.clip_end = .01, 400
    S.render.resolution_x, S.render.resolution_y = (int(q * scale) for q in size)
    S.render.filepath = str(out / f'{o.get("prefix", "")}{name}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)


def rig(kind, lift=0):
    for q in cool:
        q.location = home[q] + Vector((0, 0, lift * .1))
    for q in lights:
        bpy.data.objects.remove(q)
    lights.clear()
    floor = bpy.data.objects.get('floor')
    if floor:
        bpy.data.objects.remove(floor)
    S.view_settings.view_transform = 'Standard'; S.view_settings.exposure = 0
    if kind == 'front':
        world(.30, (1, 1, 1)); light((0, 4, 16), (0, .2, 4.5), (9, 3), 620); light((-7, 1.5, 9), (-1, .2, 4.5), (1.5, 4), 60); light((7, 1.5, 9), (1, .2, 4.5), (1.5, 4), 60)
    elif kind == 'top':
        world(.42, (1, 1, 1)); light((3, 12, -3), (0, 0, 0), (8, 8), 420); light((-6, 7, 6), (0, 0, 0), (3, 6), 160)
    else:
        world(.13, (.010, .012, .016)); S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .45
        light((-5, 9, 1), (0, 0, -.5), (2.2, 11), 620); light((6, 5, 7), (0, .2, 2), (3, 2), 330); light((3, 7, -9), (0, 0, -2), (8, 1.2), 620); light((0, 1.6, 13), (0, .2, 4.5), (8, 1.0), 170)
        me = bpy.data.meshes.new('floor'); me.from_pydata([(-60, -60, -.002), (60, -60, -.002), (60, 60, -.002), (-60, 60, -.002)], [], [(0, 1, 2, 3)])
        f = bpy.data.objects.new('floor', me); S.collection.objects.link(f)
        m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.022, .024, .028, 1); b.inputs['Roughness'].default_value = .42; me.materials.append(m)


L = float(o.get('lift', 1.2))
# the figures' own framing: compute-tray-top.png 1773 x 1240 (z -7.2255 + .00510986 px, x 3.16556 - .00510986 py),
# compute-tray-front.png (x -2.6538 + .0033256 px, y .79149 - .0033256 py); switch trays (x across, z along): nvlink-switch-tray.png 516.5 - 203.6 x, 2240 + 206.3 (z - 3.79)
VIEWS = {
    'top': lambda: (rig('top'), shoot('top', (0, 40, .16), (0, 0, .16), (1960, 1120), ortho=8.95, up=(1, 0, 0))),
    'sw_top': lambda: (rig('top'), shoot('sw_top', (0, 26, .2), (0, 0, .2), (1960, 1040), lens=95, up=(1, 0, 0))),
    'sw_topo': lambda: (rig('top'), shoot('sw_topo', (0, 40, .2), (0, 0, .2), (1960, 1040), ortho=9.8, up=(1, 0, 0))),
    'sw_open': lambda: (rig('stage'), shoot('sw_open', (4.6, 5.4, 7.2), (.1, 0, -.4), (1600, 960), lens=38)),
    'sw_rear': lambda: (rig('stage'), shoot('sw_rear', (3.0, 2.9, -.2), (.35, .1, -2.6), (1600, 900), lens=38)),
    'front': lambda: (rig('front'), shoot('front', (0, .215, 60), (0, .215, 0), (2600, 270), ortho=5.4)),
    'front_p': lambda: (rig('front'), shoot('front_p', (0, 1.0, 15), (0, .2, 3.9), (2400, 380), lens=78)),
    'closed_angle': lambda: (rig('front'), shoot('closed_angle', (-7.0, 6.4, 16.2), (.05, .1, .75), (1500, 800), lens=74)),
    'open': lambda: (rig('stage'), shoot('open', (5.4, 6.2, 9.6), (.15, 0, .15), (1600, 960), lens=38)),
    'close': lambda: (rig('stage'), shoot('close', (-2.0, 1.45, 7.2), (-.45, .16, 3.95), (1600, 900), lens=48)),
    'close_r': lambda: (rig('stage'), shoot('close_r', (2.9, 1.0, 6.2), (1.75, .2, 4.0), (1600, 900), lens=50)),
    'lift': lambda: (rig('stage', L), shoot('lift', (5.4, 4.6, 8.0), (0, .6, -.1), (1600, 960), lens=40)),
    'boards': lambda: (rig('stage', 60), shoot('boards', (3.6, 5.6, 6.0), (0, 0, -.2), (1600, 960), lens=40)),
    'rear': lambda: (rig('stage'), shoot('rear', (3.6, 2.6, -8.6), (.2, .15, -2.9), (1600, 900), lens=45)),
    'mid': lambda: (rig('stage'), shoot('mid', (2.4, 2.5, 3.2), (.75, .25, .2), (1600, 900), lens=42)),
    'gpus': lambda: (rig('stage'), shoot('gpus', (2.2, 1.9, -.6), (.9, .3, -2.6), (1600, 900), lens=45)),
    'io': lambda: (rig('stage'), shoot('io', (2.6, 2.2, 4.2), (.9, .2, 1.7), (1600, 900), lens=42)),
    'side': lambda: (rig('stage'), shoot('side', (9.0, 2.4, 3.4), (1.0, .2, .1), (1600, 700), lens=50)),
}
for v in (o.get('views') or 'top,front,open').split(','):
    VIEWS[v]()
