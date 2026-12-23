"""The campus trees: public/models/campus-trees-near.glb and campus-trees-far.glb, and tools/blender/campus-trees.blend.
blender -b --factory-startup -P tools/blender/build-campus-trees.py
then node tools/compress-models.mjs public/models/campus-trees-near.glb public/models/campus-trees-far.glb

Three broadleaf species made from numbers, after the Unreal build's tree generator (its Tools/blender_hd/trees.py: the
same three species, the same way of growing a trunk, main limbs, branches and twigs), rebuilt here for a browser.
TREE_A rounded crown (stands in for the catalog's TREE0), TREE_B taller and looser (TREE1), TREE_C broad and
low-branched (TREE2); 10 to 13 m tall at scale 1 (the site plants them at 0.6 to 2.5 of that).

Each species is written at three levels, cut from one skeleton and one cloud of leaf sprays so they agree in outline:
  _L0  near the camera: trunk, limbs, branches and twigs as tubes, and 1,500 to 2,000 leaf cards
  _L1  middle distance: trunk and main limbs, and every sixth card, larger, from the same clumps, in the tone of the
       clump's open cards (the near tree's buried cards are mostly hidden, so their mean would draw it darker)
  _L2  far: a trunk, a crown core and a ring of lobes fitted to the same leaf cloud, under 200 triangles, no cards,
       sized and toned to the middle tree
A leaf card is one quad that shows a spray of leaves from the atlas src/scenes/campus-tree-atlas.js draws (four sprays
and an opaque strip for the bark); the UVs here follow that file's layout (ATLAS below). One mesh and one material a
tree, so a tree is one draw. COLOR_0 carries the colour: this site's three foliage greens (the catalog's Foliage 0-2),
one mix per clump, a small shift per card, darker where other foliage stands between a card and the sky; bark in a
grey brown, streaked (the site's shader draws the furrows). Shading normals are not the cards' own: they point out of
the card's clump and out of the crown, so a clump lights as a rounded mass rather than as flakes.
Metres, Z up here, Y up in the files; the origin is at the ground under the trunk."""
import bpy, sys, math, random, pathlib
import numpy as np
HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parent.parent
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

SPECIES = {   # trunk height, crown radius, crown top, main limbs, spread, upward, seed, far lobes
    'TREE_A': (2.6, 4.0, 10.0, 6, 0.55, 0.75, 7, 5),
    'TREE_B': (3.4, 3.2, 11.0, 7, 0.35, 0.95, 19, 5),
    'TREE_C': (1.9, 4.6, 9.0, 5, 0.85, 0.55, 31, 6)}
# the catalog's three foliage greens (build-campus-catalog.py `leaf`), linear
GREENS = np.array([(.045, .12, .073), (.08, .18, .11), (.13, .23, .15)])
BARK = np.array((.085, .078, .068))
LIFT = 1.15   # the cards' colour over the catalog greens, for what the crown's own shade takes away
# the atlas (src/scenes/campus-tree-atlas.js): 2 x 2 spray cells across the first 31/32 of the width, bark in the last strip
ATLAS = dict(cell_w=31 / 64, cell_h=.5, bark_uv=(63 / 64, .5), lum=.544)   # lum: a spray's mean brightness where it is opaque
CARDS_L0, CARD_L0, CARD_L1, L1_EVERY = 34, (.78, 1.12), 2.25, 6      # cards per square metre of clump radius; card size; L1 size and thinning
L1_IN, L1_SHADE = .8, 70   # an L1 card stands this far out from its clump's middle, in the tone of the more open cards round it (a percentile)
L2_REACH, L2_TONE = 1.1, 1.05   # the far tree's lobes against the leaf cloud they are fitted to, so it fills and lights as the middle tree does

v3 = lambda x, y, z: np.array((x, y, z), float)
unit = lambda a: a / max(np.linalg.norm(a), 1e-9)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
every_other = lambda a: a[::2] + ([a[-1]] if len(a) % 2 == 0 else [])


def orthogonal(d, rng):
    a = v3(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))
    u = a - d * (a @ d)
    return unit(u) if np.linalg.norm(u) > 1e-3 else orthogonal(d, rng)


class Mesh:
    """Per-vertex positions, shading normals, colours and UVs; faces as index tuples."""
    def __init__(self):
        self.P, self.N, self.C, self.UV, self.F = [], [], [], [], []

    def vert(self, p, n, c, uv):
        self.P.append(p); self.N.append(n); self.C.append(c); self.UV.append(uv); return len(self.P) - 1

    def tube(self, pts, radii, sides, rng, colour):
        """A limb along pts: rings carried along the path without twist, furrows as streaks of tone along it."""
        streak = [rng.uniform(.8, 1.16) for _ in range(sides)]
        rings, u = [], None
        for i, p in enumerate(pts):
            d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
            u = orthogonal(d, rng) if u is None else unit(u - d * (u @ d))
            w = np.cross(d, u)
            ring = []
            for k in range(sides):
                a = k * math.tau / sides
                n = u * math.cos(a) + w * math.sin(a)
                ring.append(self.vert(p + n * radii[i], n, colour * streak[k], ATLAS['bark_uv']))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for k in range(sides):
                self.F.append((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))

    def object(self, name, material):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.P], [], self.F); me.update()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        loops = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops)
        uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array(self.UV, np.float32)[loops].ravel())
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        col.data.foreach_set('color', np.concatenate([np.array(self.C, np.float32), np.ones((len(self.C), 1), np.float32)], 1).ravel())
        me.color_attributes.active_color = col; me.color_attributes.render_color_index = 0
        me.normals_split_custom_set_from_vertices([tuple(unit(n)) for n in self.N])
        me.materials.append(material)
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        ob['triangles'] = sum(len(f) - 2 for f in self.F)
        return ob


def branch_path(start, direction, length, droop, rng, n=6, wander=.18):
    pts, p, d = [start], start.copy(), unit(direction)
    for _ in range(n):
        d = unit(d + v3(rng.uniform(-wander, wander), rng.uniform(-wander, wander), rng.uniform(-.1, .1) - droop * .08))
        p = p + d * (length / n)
        pts.append(p.copy())
    return pts


def skeleton(trunk_h, crown_r, top, mains, spread, up, rng):
    """Trunk, limbs by level, and the clumps: each branch's own twig ends, which carry one mass of leaves."""
    # a trunk wanders less than a limb and rights itself (droop below zero), so no tree leans as if it were falling
    trunk = branch_path(v3(0, 0, 0), v3(rng.uniform(-.05, .05), rng.uniform(-.05, .05), 1), trunk_h + 1.5, -1.5, rng, 8, .1)
    print('LEAN degrees', round(math.degrees(math.atan2(math.hypot(trunk[-1][0], trunk[-1][1]), trunk[-1][2])), 1), flush=True)
    limbs, clumps = [], []

    def grow(start, d, length, radius, level, clump):
        pts = branch_path(start, d, length, 1.0 if level else .4, rng, 5 if level < 2 else 3)
        limbs.append((pts, radius, level))
        if level >= 2:
            clump.append(pts[-1]); return
        if level == 1:
            clump = []; clumps.append(clump)
        for _ in range(rng.randint(3, 5) if level == 0 else rng.randint(3, 4)):
            t = rng.uniform(.35, .95)
            i = min(len(pts) - 2, int(t * (len(pts) - 1)))
            base = pts[i] + (pts[i + 1] - pts[i]) * rng.random()
            a = rng.uniform(0, math.tau)
            nd = unit(d * .6 + v3(math.cos(a), math.sin(a), 0) * spread + v3(0, 0, up * .6))
            grow(base, nd, length * rng.uniform(.45, .65), radius * .55, level + 1, clump)
        if level == 1: clump.append(pts[-1])
        else: clumps.extend(([pts[-1]], [pts[3]]))   # a main limb's own leaves: at its end and part way along

    for m in range(mains):
        a = m * math.tau / mains + rng.uniform(-.3, .3)
        h = trunk_h + rng.uniform(-.4, 1.4)
        start = trunk[0] + (trunk[-1] - trunk[0]) * (h / (trunk_h + 1.5))
        grow(start, v3(math.cos(a) * spread, math.sin(a) * spread, up), crown_r * rng.uniform(.9, 1.25), .16, 0, None)
    grow(trunk[-1], v3(0, 0, 1), top - trunk_h - 1.5, .12, 1, None)   # leader to the top
    return trunk, limbs, clumps


def sprays(clumps, rng):
    """The leaf cloud: for every clump, sprays on and just inside a pad round its twig ends. A pad is a ball made
    thinner along the line out of the crown and a little flat, so the foliage lies in layers that follow the crown; one
    spray in seven stands out past the pad, which keeps a clump's outline from being a clean circle."""
    balls = []
    for tips in clumps:
        c = np.mean(tips, 0)
        r = float(np.clip(max(np.linalg.norm(t - c) for t in tips) + .55, .95, 1.75)) * rng.uniform(.88, 1.12)
        balls.append((c, r))
    centre = np.average([c for c, _ in balls], 0, weights=[r * r for _, r in balls])
    out = []
    for ci, (c, r) in enumerate(balls):
        w = np.array([rng.random() ** 1.4, rng.random(), rng.random() ** 1.6]) + .08; w /= w.sum()
        tone = GREENS.T @ w * rng.uniform(.9, 1.08)
        er = unit(c - centre)
        for k in range(round(CARDS_L0 * r * r)):
            u = unit(v3(rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))
            off = (u - er * (u @ er) * .22) * v3(1.1, 1.1, .85)
            rho = rng.uniform(1.0, 1.3) if rng.random() < .14 else 1 - .5 * rng.random() ** 1.8
            out.append(dict(q=c + off * r * rho, u=u, clump=ci, c=c, r=r, rho=rho, tone=tone, k=k))
    return balls, centre, out


def exposure(points, centre, cloud):
    """0 (buried) to 1 (open to the sky and the outside) for each point, by its rank among them: how little of the
    cloud stands within 2.4 m of it on its outer, upper side."""
    P = np.array(points); n = len(P)
    out_dir = P - centre; out_dir /= np.maximum(np.linalg.norm(out_dir, axis=1, keepdims=True), 1e-6)
    look = out_dir + np.array((0, 0, .7)); look /= np.linalg.norm(look, axis=1, keepdims=True)
    occ = np.zeros(n)
    for i in range(0, n, 400):
        d = cloud[None, :, :] - P[i:i + 400, None, :]
        dist = np.linalg.norm(d, axis=2)
        along = np.einsum('ijk,ik->ij', d, look[i:i + 400])
        occ[i:i + 400] = ((dist < 2.4) & (dist > 1e-6) & (along > .35 * dist)).sum(1)
    rank = np.argsort(np.argsort(occ)) / max(1, n - 1)
    return 1 - smooth(.3, .92, rank)


def card(mesh, s, size, centre, rng, shade, lit=None):
    """One spray: a quad whose face looks out of its clump, the spray's stem at the bottom middle of its atlas cell.
    lit = (point, spread): take the shading normals as if the card stood at that point and were `spread` of its size
    (the middle tree's large cards, drawn in toward their clump, light as the near tree's small ones on its rim do)."""
    q, c = s['q'], s['c']
    out = unit(.65 * s['u'] + .35 * unit(q - centre))
    n = unit(out + v3(rng.uniform(-.8, .8), rng.uniform(-.8, .8), rng.uniform(-.6, .8)))
    t = orthogonal(n, rng)
    d1 = unit(t + (v3(0, 0, -.45) - n * (v3(0, 0, -.45) @ n)))       # the spray hangs a little
    d2 = np.cross(n, d1)
    base = q - d1 * size * .5
    cell = rng.randrange(4); flip = rng.random() < .5
    u0, v0 = (cell % 2) * ATLAS['cell_w'], (cell // 2) * ATLAS['cell_h']
    yel = rng.uniform(-.05, .07)
    tint = s['tone'] / ATLAS['lum'] * LIFT * rng.uniform(.86, 1.12) * np.array((1 + yel, 1, 1 - yel * .8)) * shade
    for a, b in ((-.5, 0), (.5, 0), (.5, 1), (-.5, 1)):
        p = base + d2 * size * a + d1 * size * b
        # the shading normal: out of the clump and out of the crown, with a little of the card's own facing
        at = p if lit is None else lit[0] + (p - q) * lit[1]
        ns = unit(.38 * unit(at - c) + .44 * unit(at - centre) + .18 * n + v3(0, 0, .08))
        uu = (.5 - a) if flip else (a + .5)
        mesh.vert(p, ns, tint * (.9 + .14 * b), (u0 + uu * ATLAS['cell_w'], v0 + b * ATLAS['cell_h']))
    k = len(mesh.P)
    mesh.F.append((k - 4, k - 3, k - 2, k - 1))
    return tint


def lobe(mesh, c, radii, colour, rng, centre, seg=5, rings=3):
    """A crown lobe for the far tree: a ball of seg by rings faces, uneven, lighter on top and darker underneath."""
    top = mesh.vert(c + v3(0, 0, radii[2]), v3(0, 0, 1), colour * 1.08, ATLAS['bark_uv'])
    grid = []
    for j in range(1, rings):
        el = math.pi * j / rings
        row = []
        for i in range(seg):
            az = math.tau * (i + .5 * (j % 2)) / seg
            d = v3(math.sin(el) * math.cos(az), math.sin(el) * math.sin(az), math.cos(el))
            p = c + d * radii * rng.uniform(.86, 1.14)
            n = unit(.6 * d + .4 * unit(p - centre) + v3(0, 0, .15))
            row.append(mesh.vert(p, n, colour * (1.08 - .36 * smooth(-.2, .9, -d[2])) * rng.uniform(.93, 1.07), ATLAS['bark_uv']))
        grid.append(row)
    bottom = mesh.vert(c - v3(0, 0, radii[2] * .8), v3(0, 0, -1), colour * .66, ATLAS['bark_uv'])
    for i in range(seg):
        mesh.F.append((top, grid[0][i], grid[0][(i + 1) % seg]))
        mesh.F.append((bottom, grid[-1][(i + 1) % seg], grid[-1][i]))
    for j in range(rings - 2):
        for i in range(seg):
            a, b = grid[j][i], grid[j][(i + 1) % seg]
            # the lower row is turned half a step, so the quads are split the short way
            c0, c1 = (grid[j + 1][(i - 1) % seg], grid[j + 1][i]) if j % 2 else (grid[j + 1][i], grid[j + 1][(i + 1) % seg])
            mesh.F.append((a, c0, c1)); mesh.F.append((a, c1, b))


def kmeans(P, k, rng):
    centres = P[np.array(rng.sample(range(len(P)), k))]
    for _ in range(24):
        owner = np.argmin(np.linalg.norm(P[:, None] - centres[None], axis=2), 1)
        centres = np.array([P[owner == i].mean(0) if (owner == i).any() else centres[i] for i in range(k)])
    return owner, centres


def build(name, material, trunk_h, crown_r, top, mains, spread, up, seed, lobes):
    rng = random.Random(seed)
    trunk, limbs, clumps = skeleton(trunk_h, crown_r, top, mains, spread, up, rng)
    balls, centre, cloud = sprays(clumps, rng)
    # most of the sprays deep in the crown are never seen: keep three in ten of them, for depth through the gaps
    open_ = exposure([s['q'] for s in cloud], centre, np.array([s['q'] for s in cloud]))
    cloud = [s for s, e in zip(cloud, open_) if e > .25 or rng.random() < .3]
    CLOUD = np.array([s['q'] for s in cloud])
    shade = .42 + .58 * exposure(CLOUD, centre, CLOUD)
    print('SHADE', name, 'cards', len(cloud), 'quartiles', np.round(np.percentile(shade, (5, 25, 50, 75, 95)), 2), flush=True)
    # the root flare, carried a little below the ground so the foot never floats on a slope
    flare = lambda i, n: .32 * (1 - .55 * i / n) + (.16, .05, .012)[i] if i < 3 else .32 * (1 - .55 * i / n)
    trunk_pts = [trunk[0] - v3(0, 0, .3)] + trunk
    trunk_r = [flare(0, 8) + .05] + [flare(i, 8) for i in range(len(trunk))]
    objs = []

    # L0
    m, crng = Mesh(), random.Random(seed + 1)
    m.tube(trunk_pts, trunk_r, 8, crng, BARK * .92)
    for pts, radius, level in limbs:
        sides = (6, 4, 3)[level]
        m.tube(pts, [radius * (1 - .7 * i / (len(pts) - 1)) for i in range(len(pts))], sides, crng, BARK * (1, 1.06, 1.14)[level])
    tints = [card(m, s, crng.uniform(*CARD_L0), centre, crng, shade[i]) for i, s in enumerate(cloud)]
    objs.append(m.object(f'{name}_L0', material))

    # L1: every few cards of each clump, larger and drawn in a little toward the clump so the outline stays where it
    # was; lit as the near tree's card at that place is (the normals are taken at the near card's size)
    m, crng = Mesh(), random.Random(seed + 2)
    m.tube(every_other(trunk_pts), every_other(trunk_r), 5, crng, BARK * .92)
    for pts, radius, level in limbs:
        if level == 0: m.tube(every_other(pts), every_other([radius * (1 - .7 * i / (len(pts) - 1)) for i in range(len(pts))]), 3, crng, BARK * 1.03)
    for i, s in enumerate(cloud):
        if s['k'] % L1_EVERY != 0: continue
        near = np.linalg.norm(CLOUD - s['q'], axis=1) < 1.3
        t = dict(s); t['q'] = s['c'] + (s['q'] - s['c']) * L1_IN
        card(m, t, CARD_L1 * crng.uniform(.88, 1.1), centre, crng, float(np.percentile(shade[near], L1_SHADE)), lit=(s['q'], sum(CARD_L0) / 2 / CARD_L1))
    objs.append(m.object(f'{name}_L1', material))

    # L2: a core and a ring of lobes fitted to the leaf cloud, in the cloud's own mean colours, so the far tree fills
    # the outline the leafy one has
    m, crng = Mesh(), random.Random(seed + 3)
    m.tube([v3(0, 0, -.3), trunk[4] * v3(.5, .5, 1), centre * v3(.6, .6, .75)], [.4, .26, .14], 4, crng, BARK * .95)
    owner, centres = kmeans(CLOUD, lobes, crng)
    T = np.array(tints) * ATLAS['lum']
    lobe(m, centre - v3(0, 0, .3), np.percentile(np.abs(CLOUD - centre), 80, axis=0) * 1.02 * L2_REACH, T.mean(0) * .86 * L2_TONE, crng, centre, 6, 4)
    for i in range(lobes):
        pts = CLOUD[owner == i]
        radii = np.maximum(np.percentile(np.abs(pts - centres[i]), 95, axis=0) * 1.16, (1.7, 1.7, 1.45)) * L2_REACH
        lobe(m, centres[i], radii, T[owner == i].mean(0) * (.93, 1.02, 1.12)[i % 3] * L2_TONE, crng, centre)
    objs.append(m.object(f'{name}_L2', material))
    for o in objs: print('TREE', o.name, 'triangles', o['triangles'], 'height', round(max(p[2] for p in CLOUD) + .5, 2), flush=True)
    return objs


bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new('Tree leaves and bark'); mat.use_nodes = True
bsdf = mat.node_tree.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = .9
trees = [o for name, spec in SPECIES.items() for o in build(name, mat, *spec)]
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'campus-trees.blend'), compress=True)
for part, levels in (('near', ('_L0', '_L1')), ('far', ('_L2',))):
    bpy.ops.object.select_all(action='DESELECT')
    for o in trees: o.select_set(o.name.endswith(levels))
    bpy.ops.export_scene.gltf(filepath=str(ROOT / f'public/models/campus-trees-{part}.glb'), use_selection=True, export_format='GLB', export_yup=True,
                              export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_extras=False, export_animations=False)
print('BUILT campus trees', flush=True)
