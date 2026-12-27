"""Look at the DGX H100 kit in Blender (Cycles), at the angles of NVIDIA's public figures and the level's own.
blender -b --factory-startup --python-exit-code 1 -P tools/blender/dgx-h100-render.py -- <kit dir> web|hd <out dir>
    [views=gpu_top,mb_top,rear,front,open,...] [samples=48] [device=cpu|gpu] [scale=1]
Reads the written GLBs, so what is seen is what ships (the web file's pierced sheets get the page's drawn holes from a small
picture made here). gpu_top, mb_top, rear and front fill the same window as the figures, so the two can be laid side by side.
Pictures are for checking only."""
import json, math, pathlib, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

a = sys.argv[sys.argv.index('--') + 1:]
kit, detail, out = pathlib.Path(a[0]), a[1], pathlib.Path(a[2])
o = dict(q.split('=', 1) for q in a[3:])
out.mkdir(parents=True, exist_ok=True)
scale = float(o.get('scale', 1))
doc = json.loads((kit / f'kit-{detail}.json').read_text())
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
        if q.parent is None:
            q.parent = root
    for q in [q for q in new if q.type == 'MESH']:
        layers.setdefault(q.get('ifxLayer') or f['group'], []).append(q)
home = {q: q.location.copy() for v in layers.values() for q in v}
whole = {q: q.data for v in layers.values() for q in v}
SPEC = doc['looks']
SHEET = {'Tray sheet hex, steel': ('hex', .0545, .86), 'Tray sheet vent, steel': ('hex', .042, .80), 'Tray sheet hex, black': ('hex', .0707, .85), 'Tray sheet slot, steel': ('slot', .045, .054)}


def holes(kind, p, q):
    """one tile of the lattice, as an alpha picture"""
    c = p * math.sqrt(3) / 2
    w, h = (2 * c, p) if kind == 'hex' else (p, q)
    n, m = 256, max(8, round(256 * h / w))
    X, Y = np.meshgrid((np.arange(n) + .5) / n * w, (np.arange(m) + .5) / m * h)
    if kind == 'hex':
        solid = np.ones_like(X)
        for cx, cy in ((0, 0), (2 * c, 0), (0, p), (2 * c, p), (c, p / 2), (c, -p / 2), (c, 1.5 * p)):
            dx, dy = np.abs(X - cx), np.abs(Y - cy)
            solid = np.where(np.maximum(dy, dx * math.sqrt(3) / 2 + dy / 2) < q * p / 2, 0, solid)
    else:
        solid = np.where((np.abs(X - w / 2) < .31 * w) & (np.abs(Y - h / 2) < .38 * h), 0., 1.)
    im = bpy.data.images.new(kind + str(p), n, m); px = np.ones((m, n, 4), np.float32); px[..., :3] = solid[..., None]; im.pixels.foreach_set(px.ravel()); im.colorspace_settings.name = 'Non-Color'; im.pack()
    return im, w * .1, h * .1                                    # the file is in metres


for m in bpy.data.materials:
    b = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    name = m.name.split('.0')[0]
    k = SPEC.get(name)
    if not b or not k:
        continue
    n, l = m.node_tree.nodes, m.node_tree.links
    if name in SHEET:
        im, w, h = holes(*SHEET[name])
        g, s, c, t = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeCombineXYZ'), n.new('ShaderNodeTexImage')
        co = n.new('ShaderNodeTexCoord')
        dx, dz = n.new('ShaderNodeMath'), n.new('ShaderNodeMath'); dx.operation = dz.operation = 'DIVIDE'; dx.inputs[1].default_value, dz.inputs[1].default_value = w, h
        l.new(co.outputs['Object'], s.inputs[0]); l.new(s.outputs['X'], dx.inputs[0]); l.new(s.outputs['Z'], dz.inputs[0]); l.new(dx.outputs[0], c.inputs[0]); l.new(dz.outputs[0], c.inputs[1])
        t.image = im; l.new(c.outputs[0], t.inputs['Vector']); l.new(t.outputs['Color'], b.inputs['Alpha'])
    elif k['finish'] in ('Peel', 'Grain', 'Blast'):              # a hint of the builds' own surface finish
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = {'Peel': 900, 'Grain': 1500, 'Blast': 2200}[k['finish']]
        c = n.new('ShaderNodeTexCoord'); u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .06; u.inputs['Distance'].default_value = .0004
        l.new(c.outputs['Object'], t.inputs['Vector']); l.new(t.outputs['Fac'], u.inputs['Height']); l.new(u.outputs['Normal'], b.inputs['Normal'])

S.render.engine = 'CYCLES'
S.cycles.samples = int(o.get('samples', 48)); S.cycles.use_denoising = True
S.cycles.transparent_max_bounces = 24
S.cycles.device = 'CPU'
if o.get('device') == 'gpu':
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices:
        d.use = d.type != 'CPU'
    S.cycles.device = 'GPU'
S.render.image_settings.file_format = 'PNG'
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True
lights, rotors = [], []
LAY = json.loads((pathlib.Path(__file__).resolve().parent / 'kits/dgx-h100/layout.json').read_text())


def light(pos, aim, size, watts, tint=(1, 1, 1)):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = watts; d.color = tint
    q = bpy.data.objects.new('l', d); S.collection.objects.link(q); q.location = B(pos)
    q.rotation_euler = (B(aim) - B(pos)).to_track_quat('-Z', 'Y').to_euler(); q.visible_camera = False
    lights.append(q)


def world(v, camera=None):
    n, l = W.node_tree.nodes, W.node_tree.links
    n.clear()
    out_, mix, bg, cam_, path = n.new('ShaderNodeOutputWorld'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBackground'), n.new('ShaderNodeBackground'), n.new('ShaderNodeLightPath')
    tc, sep, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB')     # a soft gradient, brighter overhead
    l.new(tc.outputs['Generated'], sep.inputs[0]); l.new(sep.outputs['Z'], ramp.inputs['Fac'])
    ramp.color_ramp.elements[0].color = (v * .25,) * 3 + (1,); ramp.color_ramp.elements[1].color = (v,) * 3 + (1,)
    l.new(ramp.outputs['Color'], bg.inputs['Color'])
    cam_.inputs['Color'].default_value = (*(camera or (v, v, v)), 1)
    l.new(path.outputs['Is Camera Ray'], mix.inputs['Fac']); l.new(bg.outputs[0], mix.inputs[1]); l.new(cam_.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], out_.inputs[0])


for x, y in [(x, y) for y in LAY['fanY'] for x in LAY['fanX']]:       # the page's own rotors, roughly: seven blades each
    for zr in LAY['fanRotorZ']:
        V, F = [], []
        for k in range(7):
            for r_, da, dz in ((.12, 0, -.05), (.12, .7, .05), (.40, .55, .05), (.40, 0, -.05)):
                t = k * 2 * math.pi / 7 + da; V.append(B((x + r_ * math.cos(t), y + r_ * math.sin(t), zr + dz)))
            F.append(tuple(range(len(V) - 4, len(V))))
        me = bpy.data.meshes.new('rotor'); me.from_pydata(V, [], F); q = bpy.data.objects.new('rotor', me); S.collection.objects.link(q); rotors.append(q)
        m = bpy.data.materials.get('rotor') or bpy.data.materials.new('rotor'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .021, .023, 1); me.materials.append(m)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam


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
    S.render.filepath = str(out / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)


def pose(lift=0, modules=False, near=False, front=True, keep=None):
    """keep(corners of a triangle's middle: x, y, z in tray units) -> which triangles stay: a tray on its own, as the figures show it"""
    for q in rotors:
        q.hide_render = bool(keep)
    for g, ls in layers.items():
        for q in ls:
            q.location = home[q] + Vector((0, 0, lift if g == 'cooling' else 0)) * .1
            q.hide_render = (g == 'modules' and not modules) or (g == 'near' and not near) or (g == 'front' and not front)
            me = whole[q]
            q.data = me
            if keep and not q.hide_render:
                n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) * 10
                tri = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', tri); tri = tri.reshape(-1, 3)
                mid = co[tri]
                ok = keep(mid[:, :, 0].mean(1), mid[:, :, 2].mean(1), -mid[:, :, 1].mean(1), mid[:, :, 2].max(1), -mid[:, :, 1].max(1), (-mid[:, :, 1]).max(1))
                if not ok.all():
                    d = me.copy()
                    d.attributes.new('gone', 'BOOLEAN', 'FACE').data.foreach_set('value', ~ok)
                    import bmesh
                    bm = bmesh.new(); bm.from_mesh(d); lay = bm.faces.layers.bool['gone']
                    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay]], context='FACES'); bm.to_mesh(d); bm.free()
                    q.data = d


def rig(kind):
    for q in lights:
        bpy.data.objects.remove(q)
    lights.clear()
    if bpy.data.objects.get('floor'):
        bpy.data.objects.remove(bpy.data.objects['floor'])
    S.view_settings.exposure = 0
    S.view_settings.view_transform = 'Standard'
    if kind == 'front':
        world(.42, (1, 1, 1)); light((0, 7, 18), (0, 1.8, 4.5), (9, 5), 900); light((-9, 3, 10), (-1, 1.8, 4.5), (2, 5), 160); light((9, 3, 10), (1, 1.8, 4.5), (2, 5), 160)
    elif kind == 'rear':
        world(.42, (1, 1, 1)); light((0, 6, -18), (0, 1.8, -4.5), (10, 6), 620); light((-8, 3, -11), (-1, 1.8, -4.5), (2, 5), 70); light((8, 3, -11), (1, 1.8, -4.5), (2, 5), 70)
    elif kind == 'top':
        world(.40, (1, 1, 1)); light((3, 14, -3), (0, 1, -1), (9, 9), 260); light((-7, 9, 5), (0, 1, -1), (3, 7), 90)
    else:
        world(.15, (.010, .012, .016)); S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .55
        light((-5, 12, 1), (0, 1.5, -.5), (3, 11), 1200); light((9, 6, 7), (0, 1.2, 1), (4, 3), 800); light((3, 9, -10), (0, 1, -2), (8, 1.6), 1000); light((0, 3, 14), (0, 1.8, 4.5), (8, 1.4), 330); light((10, 2.2, -2), (0, 1.0, -1), (9, 1.2), 420)
        me = bpy.data.meshes.new('floor'); me.from_pydata([(-60, -60, -.002), (60, -60, -.002), (60, 60, -.002), (-60, 60, -.002)], [], [(0, 1, 2, 3)])
        f = bpy.data.objects.new('floor', me); S.collection.objects.link(f)
        m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.022, .024, .028, 1); b.inputs['Roughness'].default_value = .42; me.materials.append(m)


# the figures' own framing. GPU tray: 275 px a unit, z = -4.48 + (px - 50) / 275, x = (638 - py) / 274, a picture of 2000 x 1269.
# Motherboard tray: 268.6 px a unit, z = -4.48 + (px - 45) / 268.6, x = (627 - py) / 268.6, 2000 x 1250.
# Rear: 255.6 px a unit, x = (595 - px) / 255.6, y = (925 - py) / 255.6, window 0..1200 x 0..940. Front: 246.4, x = (px - 607) / 246.4, y = (879 - py) / 246.4, 0..1215 x 0..890
Zg, Zm = (lambda px: -4.48 + (px - 50) / 275), (lambda px: -4.48 + (px - 45) / 268.6)
gpu_tray = lambda x, y, z, ymax, zlo, zhi: (y > 1.388) & (zhi < 2.53) & (np.abs(x) < 2.137)
mb_tray = lambda x, y, z, ymax, zlo, zhi: (y > .475) & (ymax < 1.38) & (zhi < 2.53) & (np.abs(x) < 2.137)
VIEWS = {
    'gpu_top': lambda: (rig('top'), pose(near=True, front=False, keep=gpu_tray), shoot('gpu_top', (0, 40, Zg(1000)), (0, 0, Zg(1000)), (2000, 1269), ortho=2000 / 275, up=(1, 0, 0))),
    'mb_top': lambda: (rig('top'), pose(near=True, front=False, keep=mb_tray), shoot('mb_top', ((627 - 625) / 268.6, 40, Zm(1000)), ((627 - 625) / 268.6, 0, Zm(1000)), (2000, 1250), ortho=2000 / 268.6, up=(1, 0, 0))),
    'rear': lambda: (rig('rear'), pose(near=True), shoot('rear', ((595 - 600) / 255.6, (925 - 470) / 255.6, -60), ((595 - 600) / 255.6, (925 - 470) / 255.6, 0), (1800, 1410), ortho=1200 / 255.6)),
    'front': lambda: (rig('front'), pose(near=True), shoot('front', (0, (879 - 445) / 246.4, 60), (0, (879 - 445) / 246.4, 0), (1822, 1335), ortho=1215 / 246.4)),
    'gpu_angle': lambda: (rig('top'), pose(near=True, front=False, keep=gpu_tray), shoot('gpu_angle', (9, 11, 6), (0, 1.9, -1.0), (1800, 1100), lens=70)),
    'mb_angle': lambda: (rig('top'), pose(near=True, front=False, keep=mb_tray), shoot('mb_angle', (7, 9, 7), (0, .7, -1.0), (1800, 1100), lens=64)),
    'open': lambda: (rig('stage'), pose(modules=True), shoot('open', (9.5, 6.5, 5.2), (0, 1.7, -.43), (1800, 1080), lens=44)),
    'near': lambda: (rig('stage'), pose(modules=True), shoot('near', (9.0, 3.1, 1.2), (0, 1.5, -.9), (1800, 1080), lens=50)),
    'mb_near': lambda: (rig('stage'), pose(modules=True), shoot('mb_near', (5.6, 1.75, 2.2), (.8, .75, -.6), (1800, 1000), lens=40)),
    'lift': lambda: (rig('stage'), pose(1.0, modules=True), shoot('lift', (6.4, 5.2, 4.6), (.8, 2.2, .1), (1800, 1080), lens=42)),
    'gpu_near': lambda: (rig('stage'), pose(modules=True), shoot('gpu_near', (5.2, 4.6, 2.8), (.9, 2.6, -.4), (1800, 1080), lens=46)),
    'front_p': lambda: (rig('stage'), pose(), shoot('front_p', (4.6, 3.0, 11), (.6, 1.75, 4.4), (1600, 1000), lens=50)),
    'fan_close': lambda: (rig('stage'), pose(), shoot('fan_close', (2.4, 2.5, 7.0), (1.3, 1.75, 4.4), (1600, 1000), lens=50)),
    'rear_p': lambda: (rig('stage'), pose(modules=True), shoot('rear_p', (4.4, 3.0, -10.5), (.2, 1.6, -4.4), (1600, 1000), lens=50)),
    'rear_close': lambda: (rig('stage'), pose(modules=True), shoot('rear_close', (1.9, 1.5, -7.2), (.3, .85, -4.4), (1600, 1000), lens=50)),
}
for v in o.get('views', 'gpu_top,mb_top,rear,front,open').split(','):
    VIEWS[v]()
print('RENDER_DONE')
