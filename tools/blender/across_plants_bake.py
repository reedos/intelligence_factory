"""Puts the plants of across_plants.py into Blender: packs their charts into one picture, bakes the light of the
night yard into it (web), or keeps named materials and finer geometry (hd). Called by build-across-assets.py.

The picture holds light as drawn, linear, divided by PLANT_LIFT and stored as sRGB: the page multiplies it back.
"""
import bpy, math, sys, pathlib
import numpy as np
import across_plants as AP

TAU = math.tau
SIZE = 2048
PLANT_LIFT = 2.0
SKY = ((.40, .55, 1.0), .085)              # the map's blue sky light, and the moon over it
MOON = ((.74, .84, 1.0), .16)
WARM = (1.0, .69, .38)
# name: (colour, pattern, roughness)
LOOK = {
    'clad': ((.47, .49, .50), 'ribs', .5), 'clad base': ((.15, .20, .25), 'ribs', .5), 'panel': ((.50, .49, .46), 'panels', .7),
    'roof': ((.33, .345, .36), 'seams', .5), 'trim': ((.17, .19, .21), None, .5), 'casing': ((.40, .42, .43), 'plates', .5),
    'steel': ((.21, .24, .27), None, .5), 'galv': ((.42, .44, .45), None, .5),
    'silver': ((.60, .61, .62), 'lag', .35), 'pipe blue': ((.13, .23, .33), None, .5), 'pipe red': ((.36, .11, .07), None, .5),
    'tank grey': ((.31, .335, .35), None, .5), 'radiator': ((.30, .325, .34), 'fins', .5), 'ceramic': ((.30, .16, .12), 'sheds', .3),
    'white': ((.62, .62, .60), None, .5), 'tank buff': ((.50, .44, .34), None, .5), 'concrete': ((.40, .395, .375), 'cast', .85),
    'contain': ((.44, .43, .40), 'lifts', .85), 'tower': ((.47, .455, .425), 'lifts', .9), 'tower in': ((.20, .195, .185), 'lifts', .9),
    'stack': ((.45, .455, .46), 'lifts', .5), 'stack band': ((.10, .10, .11), None, .6), 'chim red': ((.42, .075, .05), None, .7), 'chim white': ((.60, .59, .56), None, .7),
    'dark': ((.012, .012, .014), None, .9), 'shade': ((.045, .048, .052), 'fins', .9), 'basin': ((.03, .045, .055), None, .4),
    'louver': ((.27, .29, .30), 'slats', .5), 'hoods': ((.50, .52, .53), 'hoods', .5), 'grate': ((.17, .18, .19), 'grate', .6), 'rungs': ((.50, .51, .52), 'rungs', .5),
    'deck': ((.27, .275, .275), 'panels', .8), 'fan': ((.09, .095, .10), 'fan', .5), 'roller': ((.44, .45, .45), 'slats', .5), 'door': ((.16, .27, .33), None, .5),
    'glass lit': ((.10, .10, .10), 'windows', .3), 'car': ((.30, .31, .33), None, .3), 'car glass': ((.02, .025, .03), None, .2),
    'coal': ((.052, .052, .056), 'heap', .8), 'pv': ((.010, .016, .030), 'modules', .2),
}


def pt(p): return (p[0], -p[2], p[1])


class N:
    """a short hand for shader maths"""

    def __init__(s, m): s.t = m.node_tree; s.l = s.t.links

    def node(s, kind, **k):
        n = s.t.nodes.new(kind)
        for a, b in k.items(): setattr(n, a, b)
        return n

    def m(s, op, *a):
        n = s.node('ShaderNodeMath', operation=op)
        for i, v in enumerate(a):
            if hasattr(v, 'links') or hasattr(v, 'is_output'): s.l.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]

    def noise(s, vec, scale, detail=3):
        n = s.node('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; s.l.new(vec, n.inputs['Vector']); return n.outputs[0]

    def step(s, a, b, x): return s.m('SMOOTH_MIN', 1, s.m('MAXIMUM', 0, s.m('DIVIDE', s.m('SUBTRACT', x, a), b - a)), 0)


def material(name, plan=None):
    """a named look with its pattern drawn in the chart's own units (u across, v up)"""
    m = bpy.data.materials.new(name); m.use_nodes = True; q = N(m); nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF'); col, pat, rough = LOOK.get(name, ((.3, .3, .3), 'plan', .95))
    bsdf.inputs['Roughness'].default_value = rough; bsdf.inputs['Specular IOR Level'].default_value = .15
    m.diffuse_color = (*col, 1)
    uv = q.node('ShaderNodeUVMap', uv_map='chart'); sep = q.node('ShaderNodeSeparateXYZ'); q.l.new(uv.outputs[0], sep.inputs[0]); u, v = sep.outputs[0], sep.outputs[1]
    pos = q.node('ShaderNodeNewGeometry').outputs['Position']
    tone, height, emit = None, None, None
    F = lambda x, p: q.m('FRACT', q.m('DIVIDE', x, p)); LT = lambda x, a: q.m('LESS_THAN', x, a); GT = lambda x, a: q.m('GREATER_THAN', x, a)
    grime = q.m('ADD', .80, q.m('MULTIPLY', .4, q.noise(pos, .55, 4)))
    if pat == 'ribs': r = q.m('PINGPONG', u, .16); tone = q.m('ADD', .62, q.m('MULTIPLY', 2.6, r))
    elif pat == 'seams': tone = q.m('ADD', .86, q.m('MULTIPLY', .5, LT(F(u, .62), .12)))
    elif pat == 'panels': tone = q.m('SUBTRACT', 1, q.m('MULTIPLY', .28, q.m('MAXIMUM', LT(F(u, 1.3), .05), LT(F(v, .9), .07))))
    elif pat == 'plates': tone = q.m('SUBTRACT', 1, q.m('MULTIPLY', .2, q.m('MAXIMUM', LT(F(u, 1.05), .07), LT(F(v, 1.5), .05))))
    elif pat in ('fins',): tone = q.m('ADD', .28, q.m('MULTIPLY', .95, GT(F(u, .2), .45)))
    elif pat in ('slats',): tone = q.m('ADD', .35, q.m('MULTIPLY', .9, F(v, .2)))
    elif pat == 'hoods': tone = q.m('MULTIPLY', q.m('ADD', .22, q.m('MULTIPLY', 1.0, q.m('POWER', F(v, .47), .7))), q.m('SUBTRACT', 1, q.m('MULTIPLY', .5, LT(F(u, 1.3), .06))))
    elif pat == 'sheds': tone = q.m('ADD', .55, q.m('MULTIPLY', .9, GT(F(v, .16), .5)))
    elif pat == 'lag': tone = q.m('SUBTRACT', 1, q.m('MULTIPLY', .3, LT(F(v, 1.1), .08)))
    elif pat == 'lifts': tone = q.m('MULTIPLY', q.m('SUBTRACT', 1, q.m('MULTIPLY', .17, LT(F(v, 1.35), .09))), q.m('SUBTRACT', 1, q.m('MULTIPLY', .07, LT(F(u, 1.7), .08))))
    elif pat == 'cast': tone = q.m('SUBTRACT', 1, q.m('MULTIPLY', .12, LT(F(u, 1.6), .04)))
    elif pat == 'grate': tone = q.m('ADD', .55, q.m('MULTIPLY', .8, GT(F(q.m('ADD', u, v), .16), .5)))
    elif pat == 'rungs': tone = q.m('ADD', .12, q.m('MULTIPLY', .95, LT(F(v, .34), .28)))
    elif pat == 'fan': tone = q.m('ADD', .35, q.m('MULTIPLY', 1.2, GT(F(u, .72), .5)))
    elif pat == 'heap': tone = q.m('ADD', .3, q.m('MULTIPLY', 1.5, q.noise(pos, 3.2, 6))); height = q.noise(pos, 2.6, 6)
    elif pat == 'windows':
        pane = q.node('ShaderNodeTexWhiteNoise', noise_dimensions='2D'); cb = q.node('ShaderNodeCombineXYZ'); q.l.new(q.m('FLOOR', q.m('DIVIDE', u, .8)), cb.inputs[0])
        sp = q.node('ShaderNodeSeparateXYZ'); q.l.new(pos, sp.inputs[0]); q.l.new(q.m('FLOOR', q.m('ADD', sp.outputs[2], sp.outputs[1])), cb.inputs[1]); q.l.new(cb.outputs[0], pane.inputs[0])
        frame = q.m('MULTIPLY', GT(F(u, .8), .11), q.m('MULTIPLY', GT(F(v, .5), .10), 1))
        emit = q.m('MULTIPLY', frame, q.m('ADD', .38, q.m('MULTIPLY', .85, q.m('POWER', pane.outputs[0], 1.6))))
    elif pat == 'modules':
        g = q.m('MAXIMUM', LT(F(u, 1.0), .05), q.m('MAXIMUM', LT(q.m('ABSOLUTE', q.m('SUBTRACT', v, 1.3)), .035), q.m('MAXIMUM', LT(v, .06), GT(v, 2.54))))
        tone = q.m('ADD', 1, q.m('MULTIPLY', 9, g))
    if pat == 'plan':
        img = q.node('ShaderNodeTexImage', image=plan, extension='EXTEND'); uv.uv_map = 'plan'; q.l.new(uv.outputs[0], img.inputs[0]); q.l.new(img.outputs[0], bsdf.inputs['Base Color']); height = q.noise(pos, 5.5, 5)
    else:
        t = grime if tone is None else q.m('MULTIPLY', grime, tone)
        mix = q.node('ShaderNodeVectorMath', operation='SCALE'); mix.inputs[0].default_value = col; q.l.new(t, mix.inputs['Scale']); q.l.new(mix.outputs[0], bsdf.inputs['Base Color'])
        if height is None and pat in ('ribs', 'slats', 'hoods', 'fins', 'seams'): height = tone
    if height is not None:
        b = q.node('ShaderNodeBump'); b.inputs['Strength'].default_value = .35 if pat != 'plan' else .22; b.inputs['Distance'].default_value = .08; q.l.new(height, b.inputs['Height']); q.l.new(b.outputs[0], bsdf.inputs['Normal'])
    if emit is not None: bsdf.inputs['Emission Color'].default_value = (*WARM, 1); q.l.new(emit, bsdf.inputs['Emission Strength'])
    return m


def boxes(glows):
    v, f = [], []
    for (x, y, z), (a, b, c) in glows:
        i = len(v); v += [(x + sx * a / 2, y + sy * b / 2, z + sz * c / 2) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
        f += [tuple(i + k for k in q) for q in [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]]
    return v, f


def small(points, r, seg=6):
    v, f = [], []
    for (x, y, z), k in points:
        i = len(v)
        for y0, q in ((-1.0, .8), (.3, 1.0), (1.3, .45)): v += [(x + k * q * math.cos(TAU * j / seg), y + k * y0, z - k * q * math.sin(TAU * j / seg)) for j in range(seg)]
        for a in range(2): f += [(i + a * seg + j, i + a * seg + (j + 1) % seg, i + (a + 1) * seg + (j + 1) % seg, i + (a + 1) * seg + j) for j in range(seg)]
        f.append(tuple(i + 2 * seg + j for j in range(seg)))
    return v, f


def place(v, q):
    x, y, z, a = q; c, s = math.cos(a), math.sin(a); return (x + v[0] * c + v[2] * s, y + v[1], z - v[0] * s + v[2] * c)


def to_mesh(name, V, Fc, uvs, mats, smooth, names, layers):
    me = bpy.data.meshes.new(name); me.from_pydata([pt(p) for p in V], [], Fc); me.update()
    for n in names: me.materials.append(mats[n])
    me.polygons.foreach_set('material_index', [names.index(m) for m in uvs['mat']]); me.polygons.foreach_set('use_smooth', smooth)
    for n in layers:
        L = me.uv_layers.new(name=n); L.data.foreach_set('uv', [c for q in uvs[n] for p in q for c in p])
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def build(mode, out_png, bake=True, samples=1024, only=None):
    """returns {asset name: [objects]}; objects carry the materials the page or Unreal reads"""
    global SIZE
    HD = mode == 'hd'; SIZE = 4096 if HD else 2048; sites = [f(HD) for f in AP.ASSETS]; sites = [s for s in sites if not only or s.name in only]
    result = {}; bpy.context.preferences.edit.use_global_undo = False
    # one picture for all: every chart of every part, at a density that fills it
    charts = []                                         # (site, part or 'pad', chart, w, h, k)
    for s in sites:
        for p, _ in s.items: charts += [(p, i, w, h, k) for i, (w, h, k) in enumerate(p.charts)]
        if s.pad: v, f, fade = AP.pad_mesh(s.pad); s.pm = (v, f, fade); xs = [a[0] for a in v]; zs = [a[2] for a in v]; s.pb = (min(xs), max(xs), min(zs), max(zs)); charts.append((s, 'pad', s.pb[1] - s.pb[0], s.pb[3] - s.pb[2], s.pad.get('k', .8)))
    lo, hi, best = 2, 60, None
    while hi - lo > .05:
        d = (lo + hi) / 2; r = [(max(3, math.ceil(w * k * d)), max(3, math.ceil(h * k * d))) for _, _, w, h, k in charts]
        got = AP.pack(r, SIZE, SIZE)
        if got: lo, best = d, (got, r)
        else: hi = d
    got, r = best; print('PLANTS', len(charts), 'charts,', round(lo, 2), 'texels a unit,', round(sum(a * b for a, b in r) / SIZE ** 2, 3), 'full')
    where = {(id(c[0]), c[1]): (got[i], r[i], c[2], c[3]) for i, c in enumerate(charts)}

    def at(key, u, w):
        (x, y, turned), (pw, ph), cw, ch = where[key]; a, b = .5 + u / cw * (pw - 1), .5 + w / ch * (ph - 1)
        if turned: a, b = b, a
        return ((x + a) / SIZE, 1 - (y + b) / SIZE)
    mats = {n: material(n) for n in LOOK}
    img = bpy.data.images.new('plants light', SIZE, SIZE, alpha=False, float_buffer=True, is_data=True)
    tris = {}
    for s in sites:
        first, copies = ([], [], {k: [] for k in ('mat', 'chart', 'light')}, []), ([], [], {k: [] for k in ('mat', 'chart', 'light')}, [])
        for p, places in s.items:
            for n, q in enumerate(places):
                V, Fc, uvs, sm = first if n == 0 else copies; i0 = len(V); V += [place(v, q) for v in p.v]
                for ids, c, uv, m, smooth in p.f:
                    Fc.append(tuple(i0 + i for i in ids)); uvs['mat'].append(m); uvs['chart'].append(uv); uvs['light'].append([at((id(p), c), *a) for a in uv]); sm.append(smooth)
        obs = []
        for tag, (V, Fc, uvs, sm) in (('first', first), ('copies', copies)):
            if V: obs.append(to_mesh(f'{s.name} {tag}', V, Fc, uvs, mats, sm, sorted(set(uvs['mat'])), ('light', 'chart')))
        ground = None
        if s.pad:
            v, f, fade = s.pm; b = s.pb; plan, ext = AP.pad_plan(s.pad); H, W = plan.shape[:2]
            pim = bpy.data.images.new(f'{s.name} pad colour', W, H, float_buffer=True, is_data=True); px = np.ones((H, W, 4), np.float32); px[..., :3] = plan[::-1]; pim.pixels.foreach_set(px.ravel()); pim.update()
            mats[s.name + ' pad'] = material(s.name + ' pad', pim)
            uvs = {'mat': [s.name + ' pad'] * len(f), 'light': [[at((id(s), 'pad'), v[i][0] - b[0], v[i][2] - b[2]) for i in q] for q in f],
                   'fade': [[(fade[i], 0) for i in q] for q in f], 'plan': [[((v[i][0] - ext[0]) / (ext[1] - ext[0]), 1 - (v[i][2] - ext[2]) / (ext[3] - ext[2])) for i in q] for q in f]}
            uvs['chart'] = uvs['plan']
            ground = to_mesh(f'{s.name} ground', v, f, uvs, mats, [False] * len(f), [s.name + ' pad'], ('light', 'fade', 'plan'))
        extra = []
        warm = bpy.data.materials.get('Yard lamp') or lamp_mat('Yard lamp', (1, .76, .46), 3.2); red = bpy.data.materials.get('Plant obstruction light') or lamp_mat('Plant obstruction light', (1, .12, .08), 8)
        for nm, (v, f), m in (('lamps', boxes(s.glows), warm), ('beacons', small(s.beacons, 1), red)):
            if v:
                me = bpy.data.meshes.new(f'{s.name} {nm}'); me.from_pydata([pt(p) for p in v], [], f); me.update(); me.materials.append(m); o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o); extra.append(o)
        result[s.name] = dict(body=obs, ground=ground, extra=extra, site=s)
        if bake: bake_site(s, obs, ground, extra, img, mats, samples, result)
        for o in obs + ([ground] if ground else []) + extra: o.hide_render = True
    if bake: finish(img, where, got, r, out_png)
    # what is exported
    for n, g in result.items():
        if mode == 'web':
            for o in g['body']: strip(o, 'Plant baked', ('light',))
            if g['ground']: strip(g['ground'], 'Plant ground', ('light', 'fade'))
        t = sum(len(p.vertices) - 2 for o in g['body'] + ([g['ground']] if g['ground'] else []) + g['extra'] for p in o.data.polygons); print('PLANTS', n, t, 'triangles')
    return result


def lamp_mat(n, c, k):
    m = bpy.data.materials.new(n); m.use_nodes = True; p = m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Emission Color'].default_value = (*c, 1); p.inputs['Emission Strength'].default_value = k; return m


def strip(o, name, keep):
    me = o.data; me.materials.clear(); m = bpy.data.materials.get(name) or bpy.data.materials.new(name); me.materials.append(m); me.polygons.foreach_set('material_index', [0] * len(me.polygons))
    for L in [l.name for l in me.uv_layers if l.name not in keep]: me.uv_layers.remove(me.uv_layers[L])


def lights(s):
    """the yard's lamps, for the bake only"""
    made = []
    for x, y, z, w, kind in s.lamps:
        up = kind.startswith('up'); wall = kind.startswith('wall'); L = bpy.data.lights.new('yard', 'SPOT' if (up or wall or kind == 'yard') else 'POINT'); L.color = WARM if not up else (1.0, .80, .58); L.shadow_soft_size = .25 if not up else .4
        o = bpy.data.objects.new('yard', L); bpy.context.scene.collection.objects.link(o); o.location = pt((x, y, z)); made.append(o)
        if kind == 'yard': L.energy = 620 * w; L.spot_size = math.radians(150); L.spot_blend = 1
        elif wall:
            d = {'f': (0, 1), 'k': (0, -1), 'r': (1, 0), 'l': (-1, 0)}[kind[-1]]; L.energy = 210 * w; L.spot_size = math.radians(150); L.spot_blend = 1
            from mathutils import Vector
            o.rotation_euler = Vector(pt((d[0] * .45, -1, d[1] * .45))).to_track_quat('-Z', 'Y').to_euler()
            o.location = pt((x + d[0] * .15, y + .1, z + d[1] * .15))
        elif up:
            from mathutils import Vector
            cx = float(kind[2:]); L.energy = 2600 * w; L.spot_size = math.radians(80); L.spot_blend = 1; L.shadow_soft_size = .5
            o.rotation_euler = Vector(pt(((cx - x) * .42, 11.5, -z * .42))).to_track_quat('-Z', 'Y').to_euler()
        else: L.energy = 120 * w
    return made


def bake_site(s, obs, ground, extra, img, mats, samples, result):
    shade = []                                          # other assets that stand on this one: there for their shadows only
    for n, places in s.shade:
        for o in result[n]['body']:
            for x, z, k in places: c = bpy.data.objects.new('shade', o.data); c.location = pt((x, 0, z)); c.scale = (k, k, k); bpy.context.scene.collection.objects.link(c); shade.append(c)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 4; sc.cycles.sample_clamp_indirect = 2
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.refresh_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (*SKY[0], 1); bg.inputs[1].default_value = SKY[1]
    sun = bpy.data.lights.new('moon', 'SUN'); sun.color = MOON[0]; sun.energy = MOON[1]; sun.angle = math.radians(14); so = bpy.data.objects.new('moon', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(-28), math.radians(-24), 0)
    ls = lights(s) + [so]
    b = sc.render.bake; b.use_clear = False; b.margin = 2; b.margin_type = 'EXTEND'; b.use_pass_direct = b.use_pass_indirect = b.use_pass_diffuse = b.use_pass_emit = True; b.use_pass_glossy = b.use_pass_transmission = False
    for o in extra: o.visible_shadow = False
    for o in obs[:1] + ([ground] if ground else []):
        for m in o.data.materials:
            n = m.node_tree.nodes.get('bake') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'bake'; n.image = img; m.node_tree.nodes.active = n
        o.data.uv_layers.active = o.data.uv_layers['light']; o.data.uv_layers['light'].active_render = True
        for q in bpy.context.selected_objects: q.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='COMBINED')
    for m in {m for o in obs[:1] + ([ground] if ground else []) for m in o.data.materials}: m.node_tree.nodes.remove(m.node_tree.nodes['bake'])
    for o in ls + shade: bpy.data.objects.remove(o, do_unlink=True)


def finish(img, where, got, r, out_png):
    """fill the gaps between charts from their neighbours, so small sizes never pull in black; store as sRGB"""
    a = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(SIZE, SIZE, 4)[::-1, :, :3].copy()
    k = np.zeros((SIZE, SIZE), bool)
    for (x, y, t), (w, h) in zip(got, r):
        if t: w, h = h, w
        k[y:y + h, x:x + w] = True
    pyr = [(a * k[..., None], k.astype(np.float32))]
    while pyr[-1][1].shape[0] > 1:
        c, m = pyr[-1]; H = m.shape[0] // 2; c2 = c.reshape(H, 2, H, 2, 3).sum((1, 3)); m2 = m.reshape(H, 2, H, 2).sum((1, 3)); d = np.maximum(m2, 1); pyr.append((c2 / d[..., None], (m2 > 0).astype(np.float32)))
    f = pyr[-1][0]
    for c, m in reversed(pyr[:-1]): f = np.where(m[..., None] > 0, c, f.repeat(2, 0).repeat(2, 1))
    f = np.clip(f / PLANT_LIFT, 0, 1); e = np.where(f <= .0031308, f * 12.92, 1.055 * f ** (1 / 2.4) - .055)
    np.save(str(pathlib.Path(out_png).with_suffix('.npy')), (e * 255 + .5).astype(np.uint8)); print('PLANTS light', out_png)
