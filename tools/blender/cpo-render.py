"""Look at the CPO level's hardware in Blender (Cycles) at the angles of the public photos and of the level's own views.
blender -b --factory-startup --python-exit-code 1 -P tools/blender/cpo-render.py -- <cpo-hardware.glb, not meshopt-compressed> <out dir>
    [views=front,nose,...] [variant=ring|mzm] [lids=1|0] [samples=48] [size=1600x950] [col=<board picture png/webp>] [surf=...]
Reads the written GLB, so what is seen is what ships. Pictures are for checking only."""
import json, math, pathlib, sys
import bpy
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; glb, out = pathlib.Path(a[0]), pathlib.Path(a[1]); o = dict(q.split('=', 1) for q in a[2:]); out.mkdir(parents=True, exist_ok=True)
ROOT = pathlib.Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=str(glb))
root = next(q for q in bpy.data.objects if q.parent is None and q.type == 'EMPTY'); meta = json.loads(root['ifx'])
kind = o.get('variant', 'ring'); lids = o.get('lids', '1') == '1'
B = lambda p: Vector((p[0] * .01, -p[2] * .01, p[1] * .01))
hide = {g for k, gs in meta['variantGroups'].items() if k != kind for g in gs} | set(meta['coolingGroups'].values()) | {'CPO_RING_DETAIL', 'CPO_MZM_DETAIL'} | (set() if lids else {'CPO_OSA_LIDS', 'CPO_MZM_LID'})
for q in bpy.data.objects:
    if q.type == 'MESH' and any(p and p.name in hide for p in (q.parent,)): q.hide_render = True
for m in bpy.data.materials:
    b = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    if not b: continue
    if m.name.startswith('Midnight laminate'):
        n, l = m.node_tree.nodes, m.node_tree.links
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(o.get('col', str(ROOT / 'public/textures/pcb/cpo-col.webp'))); l.new(t.outputs[0], b.inputs['Base Color'])
        u = n.new('ShaderNodeTexImage'); u.image = bpy.data.images.load(o.get('surf', str(ROOT / 'public/textures/pcb/cpo-surf.webp'))); u.image.colorspace_settings.name = 'Non-Color'
        c, g = n.new('ShaderNodeUVMap'), n.new('ShaderNodeMapping'); g.inputs['Scale'].default_value[1] = -1; g.inputs['Location'].default_value[1] = 1   # the page loads pictures bottom up
        l.new(c.outputs[0], g.inputs[0]); l.new(g.outputs[0], t.inputs[0]); l.new(g.outputs[0], u.inputs[0])
        s = n.new('ShaderNodeSeparateColor'); l.new(u.outputs[0], s.inputs[0]); l.new(s.outputs[1], b.inputs['Roughness']); l.new(s.outputs[2], b.inputs['Metallic'])
        k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = .35; k.inputs['Distance'].default_value = .0001; l.new(s.outputs[0], k.inputs['Height']); l.new(k.outputs[0], b.inputs['Normal'])
    if 'champagne' in m.name or 'Laser cage' in m.name or 'frame molding' in m.name:   # a hint of the builds' own blasted finish
        n, l = m.node_tree.nodes, m.node_tree.links; t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1800; c = n.new('ShaderNodeTexCoord'); u = n.new('ShaderNodeBump')
        u.inputs['Strength'].default_value = .08; u.inputs['Distance'].default_value = .0004; l.new(c.outputs['Object'], t.inputs['Vector']); l.new(t.outputs[0], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
S.render.engine = 'CYCLES'; S.cycles.samples = int(o.get('samples', 48)); S.cycles.use_denoising = True
p = bpy.context.preferences.addons['cycles'].preferences
try:
    p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type != 'CPU'
    S.cycles.device = 'GPU'
except Exception: pass
S.view_settings.view_transform = 'AgX'; S.render.image_settings.file_format = 'PNG'
W, H = (int(v) for v in o.get('size', '1600x950').split('x')); S.render.resolution_x, S.render.resolution_y = W, H
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links; bg = n['Background']
tc, sep, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB'); l.new(tc.outputs['Generated'], sep.inputs[0]); l.new(sep.outputs['Z'], ramp.inputs['Fac'])
v = float(o.get('fill', .55)); ramp.color_ramp.elements[0].color = (v * .2,) * 3 + (1,); ramp.color_ramp.elements[1].color = (v,) * 3 + (1,); l.new(ramp.outputs[0], bg.inputs[0])


def light(pos, aim, size, watts, tint=(1, 1, 1)):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = watts; d.color = tint
    q = bpy.data.objects.new('l', d); S.collection.objects.link(q); q.location = B(pos); q.rotation_euler = (B(aim) - B(pos)).to_track_quat('-Z', 'Y').to_euler(); q.visible_camera = False


light((10, 45, 10), (4, 0, 0), (.5, .3), 5); light((45, 22, 18), (12, 2, 0), (.35, .2), 3); light((-25, 28, -25), (0, 0, 0), (.3, .2), 2)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam; cam.data.clip_start = .001
VIEWS = {
    'front': ((60, 3.4, 0), (15, 2.0, 0), 135), 'nose': ((24, 4.4, 3.4), (16.4, 2.2, 1.3), 50), 'quarter': ((31, 16, 19), (12.5, 1.4, 0), 50),
    'els': ((20.1, 13.0, 15.5), (11.6, 1.6, 0), 32), 'cages': ((-1.5, 13, 13), (10.5, 2, 0), 40), 'top': ((0, 42, .01), (1.5, 0, 0), 50), 'package': ((-3.5, 12, 13), (0, .8, 0), 45), 'photo': ((-6, 24, 7), (-3.2, 0, .3), 50),
    'wing': ((-13.5, 9.5, 11), (-8.9, .2, 1.2), 45), 'corner': ((8.6, 5.2, 9.6), (4.2, .8, 4.2), 50), 'overview': ((1.2, 28.8, 36.2), (1.2, 1.17, -1.42), 50), 'low': ((-12, 5, 15), (-4, .5, 3), 40),
    'mzmnose': ((21, 6.5, 8), (12.6, 2.2, 1.0), 45), 'mzmels': ((13.3, 14.8, 17), (9.3, 2.0, 0), 36), 'post': ((24, 8, 14), (15.4, 1.9, 6.6), 60),
}
for name in o.get('views', 'front,nose,quarter,els,package,wing').split(','):
    pos, aim, lens = VIEWS[name]; cam.location = B(pos); cam.rotation_euler = (B(aim) - B(pos)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
    S.render.filepath = str(out / f'{o.get("tag", "")}{name}.png'); bpy.ops.render.render(write_still=True); print('VIEW', name)
