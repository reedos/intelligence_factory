"""Level 9, the copper cable plugs: real parts in place of the stand-ins (written 12/09/2026).

The website's copy, as of 12/12/2026: every plug has one cable of sixteen pairs (the Unreal build's copy, Tools/
blender_hd/copper_parts_kit_hd.py there, still draws two cables on the DAC and ACC, and reads the build script's
CABLE_PITCH, which the site's no longer has). How to run it for the site: research/unreal-carryback-2026-12-03.md,
section 47. The rest of this note is as written for the Unreal build.

What: a kit of ADDED high-detail geometry for the three twin-port OSFP copper plugs of level 9 (DAC, ACC, AEC; the same
hardware on all four chipset maps), in exactly the frame and units of SourceArt/hd/assets/side/copper-hardware.glb
(metres, +Y up, x across the plugs, z along them with the host at +z and the cable at -z), so Unreal places every mesh
with the transform of the level's existing copper hardware and no offset. Three GLBs, one mesh object per material,
each named exactly as its material, single-sided materials, closed outward-facing solids:
  copper-twinax.glb  the 48 twinax pairs (16 a plug) from the cable into the paddle card: an aluminium-polyester
                     shield tape wrapped as a spiral (its lap is a 30 um step that climbs the pair), two insulated
                     conductors bared of tape for 1.6 mm, each conductor stripped and laid on its pad under a solder
                     bead, the drain wire out of the tape's end, forward between the insulations and down to its
                     ground pad; and on each face of each card a stamped tin-plated ground bar that lies on the tape
                     ends, with three arms that step down to feet soldered on ENIG lands.
  copper-cable.glb   the three cables (one a plug; until 12/12/2026 two each on the DAC and ACC): the jacket (black; the AEC's
                     purple), its braid folded back over the jacket's end with the weave in the geometry, a brass
                     ferrule pressed to a hexagon over the fold, the overall foil wrap running on from the jacket to
                     where the pairs have gathered into their round pack, a WHOLE moulded strain-relief boot (a flange
                     and a collar either side of the backshell's rear wall, a tapered body with six flex grooves, wall
                     0.45 to 2 mm), and the jacket on to a clean cut end that shows braid, wrap, filler and each pair's
                     tape, insulation, conductors and drain. In the cut the pairs stand where the site packs them,
                     except the AEC's sixteen, whose places there overlap (six pairs 1.2 mm wide on a ring that
                     gives them 0.95 mm): they are laid up again in two rings round the centre (11 and 5). The cut
                     is 5 mm behind the end of the light paths, so nothing rides those places.
  copper-shell.glb   what the plain shells lack: in each backshell lower half a rear wall with a round seat for each
                     boot, two cradle ribs under the ferrules, a parting lip along the walls and screw bosses with
                     brass threaded inserts; a six-lobe pan-head screw over each of the lower cases' twelve slotted
                     discs; on each outer wall a spring-steel latch release arm with two guides, from the backshell to
                     a ramp in the latch pocket.
and kit.json beside them: per piece what it replaces (the meshes of copper-hardware.glb to hide, each a whole mesh,
with bounds) or sits over, its materials with a suggested look (linear base colour, metallic, roughness, finish word),
triangles, the numbers measured from the model, those read from the build script and those chosen here.

Why: the 12/06/2026 audit of level 9 at 4K (Docs/AUDIT-1206.md) found "cables that end as stubs, strain reliefs like
paper cut-outs". The website's hardware (Tools/blender_hd/site/build-links.py through hd_wrap.py) draws each cable as
the lower half of a 0.6 mm boot shell with the pairs lying open in it and a 9 mm jacket stub; the pairs themselves
(the reference internals) are eight-sided insulation, five- and six-sided wire, a twelve-sided tape opened along its
top with coincident faces, and solder as squashed eight-sided spheres; the backshell is a plain U-channel open at
both ends; the case screws are slotted discs; the latch is a flat dark rectangle. Full frame, each reads as a
placeholder.

Representative parts: no public drawing gives the inside of these cable assemblies (the site's notes name NVIDIA's
MCP4Y10/MCA4J80 and Credo's 800G AEC for outside dimensions only). The termination (drain to a ground pad, a ground
bar over the tape ends), the crimp (braid folded back under a hexagon-crimped ferrule), the boot, the backshell's
ribs and bosses and the latch release arm are plausible parts of the kind, drawn from how 26 to 32 AWG twinax
assemblies in die-cast shells are generally built. No vendor names, no logos, no printed text.

Where the numbers come from. Nothing the kit attaches to is typed in:
  - read from the site's build script at run time (its top-level constants and the heads' list in copper()): the
    plugs' kinds and places, the backshell's extent and width, the card's top, the shell's width; each is checked
    against the model and a disagreement fails the build;
  - measured from copper-hardware.glb at run time: every pair's centre line (the ring centres of the old conductor
    tubes, 13 stations, with those of the old closed tape tube, 15, joined by a centripetal Catmull-Rom curve; the
    lateral axis is tangent x up, as the site's sweep), the insulation, conductor and drain radii, the drain's
    offset, the old tape's envelope (the new tape lies within it), each conductor's and drain's landing (the centre
    of its old solder blob), the card's faces and rear edge, each cable's centre, jacket radius, boot mouth radius
    and cut end (the old stubs and half shells), each backshell half's walls and floor (rays cast inside it), the
    lower cases' floor screws and latch pockets, and the place where each cable's pairs have come into their round
    pack (the z where they stand widest apart: the site's routes reach their pack places there and wander again
    behind it, so the overall wrap's mouth is set 0.7 mm behind that place and hides the rest);
  - chosen here (CH, in cm, listed in kit.json "chosen_cm"): wall thicknesses, strip lengths, the ferrule, the boot's
    ribs, the ground bar, screw heads, the latch arm.
The light paths of the level ride the pairs' centre lines, which are kept exactly. Where two of the site's routes
pass through one another on the way into the pack the new tapes do too (kit.json "pairs_through_pairs"; reported,
not failed: moving a pair would take it off its light path).

Checks (any failure prints COPPER_KIT_FAIL and ends with exit code 1): every part is a closed, consistently wound
solid, turned outward by the sign of its volume; no group of parts passes through existing geometry other than what
it is fitted to (kit.json "groups": the terminations on the card's traces, the ground bars' lands 0.01 mm into the
card, the backshell fittings 0.05 mm into the backshell's walls and floor, the screw heads over the old discs, the
latch arms over the old pockets), and each such group does touch what carries it; round parts are drawn with 24 sides
or more (wires, insulation and the cut end 24, the tape's section 26, screws 36, bosses 40, boots and jackets 48,
ferrules 72; declared by the calls that make them, not measured afterwards); the cables' own joints have air
or contact, never overlap (flange and ferrule over the backshell's floor, collars inside its walls, the pairs
inside the wrap's bore at its mouth); no drain wire cuts its pair's stripped conductors; the triangle budget
(400,000); the frame: each GLB is read back from disk beside copper-hardware.glb and its bounds must equal what was
built to 1 um, its nodes carry no transform and its meshes are named as their materials.

Usage:
blender -b --factory-startup --python-exit-code 1 -P Tools/blender_hd/copper_parts_kit_hd.py -- [out_dir] [preview_dir]
        [views=overview,dac,acc,aec,dac_fan,...] [samples=64] [device=gpu|cpu] [before=1] [res=1920x1080]
out_dir defaults to SourceArt/hd/assets/side-copper-parts. With preview_dir it renders Cycles stills of the GLBs as
written (read back from disk) with the existing hardware, <view>_after.png with the replaced meshes hidden and, for
the main views, <view>_before.png of the existing hardware alone; the lifted covers, upper backshell halves and pull
tabs (see-through in the app) are left out of the stills. The first four views are the app's own (the level's
overview and the three part views of Bundle/levels/9-copper-*/sidecar.json). Prints COPPER_KIT_DONE."""
import sys, math, json, ast, pathlib, struct, time
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
pos_args = [a for a in args if '=' not in a]
OPTS = dict(a.split('=', 1) for a in args if '=' in a)
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(pos_args[0]).resolve() if pos_args else ROOT / 'SourceArt/hd/assets/side-copper-parts'
PREVIEW = pathlib.Path(pos_args[1]).resolve() if len(pos_args) > 1 else None
KNOWN = {'views', 'samples', 'device', 'before', 'res'}
if set(OPTS) - KNOWN or len(pos_args) > 2:
    print('COPPER_KIT_FAIL unknown argument', sorted(set(OPTS) - KNOWN), pos_args[2:])
    raise SystemExit(1)
SAMPLES = int(OPTS.get('samples', '64'))
DEVICE = OPTS.get('device', 'gpu')
BEFORE = OPTS.get('before', '1') == '1'
RES = [int(v) for v in OPTS.get('res', '1920x1080').split('x')]
HW_GLB = ROOT / 'SourceArt/hd/assets/side/copper-hardware.glb'
SITE_PY = ROOT / 'Tools/blender_hd/site/build-links.py'
SIDECAR = next((p for p in (ROOT / 'Bundle/levels/9-copper-rubin/sidecar.json', ROOT / 'Bundle/levels/9-copper-gb200/sidecar.json') if p.exists()), None)
BUDGET = 400000
CM = 0.01
pi, sin, cos, sqrt, rad = math.pi, math.sin, math.cos, math.sqrt, math.radians
UP = np.array([0.0, 1.0, 0.0])
FAIL, NOTES = [], []
T0 = time.time()

# ---------------------------------------------------------------------------------------------------------------------
# the pieces (one GLB each) and their materials: name -> (base colour, linear RGB; metallic; roughness; finish; note)
# ---------------------------------------------------------------------------------------------------------------------
P_TWINAX, P_CABLE, P_SHELL = 'copper-twinax', 'copper-cable', 'copper-shell'
TAPE, INSUL, COPPER, DRAINW, SOLDER, GBAR, LAND = ('Plug twinax tape', 'Plug twinax insulation', 'Plug twinax copper', 'Plug drain wire',
                                                    'Plug solder', 'Plug ground bar', 'Plug ground land')
JACKET, PURPLE, BRAID, WRAP, FILLER, FERRULE, BOOT = ('Plug cable jacket', 'Plug cable jacket purple', 'Plug cable braid', 'Plug cable wrap',
                                                      'Plug cable filler', 'Plug crimp ferrule', 'Plug strain boot')
E_TAPE, E_INSUL, E_COPPER, E_DRAIN = 'Plug cable end tape', 'Plug cable end insulation', 'Plug cable end copper', 'Plug cable end drain'
INSERT, SCREW, RECESS, ARM, BRASS = 'Plug backshell insert', 'Plug screw steel', 'Plug screw recess', 'Plug latch arm', 'Plug threaded insert'
MATERIALS = {
    TAPE: ((0.62, 0.65, 0.69), 0.85, 0.34, 'Brushed', 'aluminium-polyester shield tape, spiral wrapped: satin, not mirror'),
    INSUL: ((0.80, 0.78, 0.72), 0.0, 0.50, 'none', 'foamed polyolefin insulation, off-white, slightly waxy'),
    COPPER: ((0.95, 0.58, 0.40), 1.0, 0.35, 'Machined', 'bare (silver-flashed) copper conductor where the insulation is stripped'),
    DRAINW: ((0.72, 0.72, 0.70), 1.0, 0.40, 'Machined', 'tinned copper drain wire'),
    SOLDER: ((0.80, 0.81, 0.82), 1.0, 0.22, 'none', 'reflowed solder: smooth and bright'),
    GBAR: ((0.74, 0.74, 0.72), 1.0, 0.36, 'Brushed', 'stamped tin-plated copper ground bar'),
    LAND: ((0.85, 0.66, 0.36), 0.7, 0.30, 'none', 'ENIG land under each ground-bar foot (as the card\'s via rings)'),
    JACKET: ((0.018, 0.020, 0.022), 0.0, 0.55, 'Grain', 'black PVC cable jacket, matt'),
    PURPLE: ((0.20, 0.07, 0.34), 0.0, 0.60, 'Grain', 'the AEC\'s purple LSZH jacket (as the existing stub)'),
    BRAID: ((0.70, 0.70, 0.68), 1.0, 0.42, 'none', 'tinned copper braid: the weave is in the geometry'),
    WRAP: ((0.60, 0.63, 0.66), 0.85, 0.30, 'Brushed', 'overall aluminium-polyester wrap under the braid'),
    FILLER: ((0.045, 0.050, 0.055), 0.0, 0.80, 'none', 'dark filler between the pairs at a cut'),
    FERRULE: ((0.62, 0.60, 0.55), 1.0, 0.30, 'Machined', 'nickel-plated brass crimp ferrule'),
    BOOT: ((0.016, 0.018, 0.020), 0.0, 0.62, 'Grain', 'black moulded TPE strain-relief boot'),
    E_TAPE: ((0.62, 0.65, 0.69), 0.85, 0.34, 'none', 'cut end: each pair\'s shield tape'),
    E_INSUL: ((0.80, 0.78, 0.72), 0.0, 0.50, 'none', 'cut end: insulation'),
    E_COPPER: ((0.95, 0.58, 0.40), 1.0, 0.30, 'none', 'cut end: conductors, freshly cut'),
    E_DRAIN: ((0.72, 0.72, 0.70), 1.0, 0.35, 'none', 'cut end: drain wires'),
    INSERT: ((0.028, 0.031, 0.035), 0.0, 0.55, 'Grain', 'the backshell\'s own moulded black (as "Molded black backshell")'),
    SCREW: ((0.60, 0.61, 0.62), 1.0, 0.35, 'Machined', 'zinc-plated steel screw heads'),
    RECESS: ((0.030, 0.030, 0.035), 0.5, 0.45, 'none', 'the floor of a six-lobe drive recess, in shade'),
    ARM: ((0.60, 0.62, 0.64), 1.0, 0.32, 'Brushed', 'stainless spring-steel latch release arms'),
    BRASS: ((0.75, 0.53, 0.19), 1.0, 0.30, 'Machined', 'brass threaded inserts in the backshell bosses'),
}

# numbers CHOSEN here (cm); everything else is read from the build script or measured from copper-hardware.glb
CH = {
    'tape_t': 0.004,            # shield tape over the pair (40 um drawn; 25 um real)
    'tape_step': 0.003,         # the spiral overlap's step
    'tape_pitch_steps': 1.5,    # mesh columns the seam advances per station (one turn in tape_n / 1.5 stations: 7.8 mm)
    'tape_ds': 0.045,           # station spacing along a pair
    'tape_n': 26,               # sides of the tape section
    'strip_tape': 0.16,         # tape stripped back this far from the insulation's end
    'cond_flat': (0.055, 0.02),   # the stripped conductor lies on its pad from this far behind the old fillet's centre to this far ahead
    'pad_gap': 0.0005,          # wire above the pad top (solder between)
    'bar_z': (-0.36, -0.24),    # ground bar, from the card's rear edge (behind it: the pairs meet the card end-on)
    'bar_t': 0.015, 'arm_w': 0.07, 'foot': (0.03, 0.13),  # foot from, to in front of the card's rear edge
    'jacket_wall': 0.045, 'braid_t': 0.018, 'wrap_t': 0.006,
    'strip_jacket': -0.42,      # the jacket's end, from the backshell's front face (inside the backshell)
    'wrap_lead': 0.07,          # the overall wrap ends this far behind the place where the pairs reach their pack
    'ferrule': (-0.52, -0.96),  # crimp ferrule, from the backshell's front face
    'ferrule_t': (0.05, 0.025),  # wall at the round ends, least wall at the hex flats
    'wall_t': 0.08,             # the rear wall let into the backshell (as its own walls)
    'boot_flange': (0.07, 0.06), 'boot_collar': (0.14, 0.06), 'boot_ribs': 6,
    'cradle_z': (-0.60, -0.82), 'cradle_t': 0.08, 'cradle_top': -0.16,   # from the front face; top below the parting plane
    'boss_z': -0.26, 'boss_r': 0.11,
    'screw_r': 0.078, 'screw_h': 0.036,
    'arm_t': 0.02, 'arm_h': 0.1,
}


# ---------------------------------------------------------------------------------------------------------------------
# the site build script's own numbers
# ---------------------------------------------------------------------------------------------------------------------
def site_numbers(path):
    """Top-level constants of build-links.py (scene cm) and the three heads' kinds and places from copper()."""
    want = {'TWINAX', 'OSFP_W', 'BACK', 'FRONT', 'GUARD', 'PLATE', 'WALL_H', 'LIFT', 'STOP', 'HEIGHT', 'TOPS',
            'BACKSHELL', 'BACKSHELL_W', 'BACKSHELL_R', 'CARD_TOP'}
    tree = ast.parse(path.read_text(encoding='utf-8'))
    env = {}
    for node in tree.body:
        if isinstance(node, ast.Assign):
            names = []
            for t in node.targets:
                names += [t.id] if isinstance(t, ast.Name) else [e.id for e in getattr(t, 'elts', []) if isinstance(e, ast.Name)]
            if names and set(names) <= want:
                exec(compile(ast.Module([node], []), str(path), 'exec'), {}, env)
    heads = None
    for fn in tree.body:
        if isinstance(fn, ast.FunctionDef) and fn.name == 'copper':
            for node in ast.walk(fn):
                if isinstance(node, ast.For) and isinstance(node.iter, ast.List):
                    try:
                        v = ast.literal_eval(node.iter)
                    except ValueError:
                        continue
                    if v and all(isinstance(e, tuple) and len(e) == 2 and isinstance(e[0], str) for e in v):
                        heads = v
    missing = want - set(env)
    if missing or not heads:
        raise SystemExit(f'COPPER_KIT_FAIL build-links.py: not found {sorted(missing)} heads={heads}')
    env['HEADS'] = heads
    return env


# ---------------------------------------------------------------------------------------------------------------------
# reading the existing hardware
# ---------------------------------------------------------------------------------------------------------------------
def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.data.objects if o not in before]


def site_co(o):
    """vertices in the site's frame, cm: glTF (x, y, z) = Blender (x, z, -y)"""
    n = len(o.data.vertices)
    co = np.empty(n * 3)
    o.data.vertices.foreach_get('co', co)
    m = np.array(o.matrix_world)
    w = co.reshape(n, 3) @ m[:3, :3].T + m[:3, 3]
    return np.stack([w[:, 0], w[:, 2], -w[:, 1]], 1) / CM


def islands(o, weld=None):
    """connected pieces of a mesh: (vertices, [index arrays]); weld joins vertices closer than weld (cm) first"""
    v = site_co(o)
    ne = len(o.data.edges)
    e = np.empty(ne * 2, dtype=np.int64)
    o.data.edges.foreach_get('vertices', e)
    e = e.reshape(ne, 2)
    if weld:
        _, inv = np.unique(np.round(v / weld).astype(np.int64), axis=0, return_inverse=True)
        inv = inv.reshape(-1)
    else:
        inv = np.arange(len(v))
    parent = list(range(int(inv.max()) + 1))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    for a, b in inv[e].tolist():
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra
    roots = np.array([find(a) for a in inv.tolist()])
    order = np.argsort(roots, kind='stable')
    cuts = np.nonzero(np.diff(roots[order]))[0] + 1
    return v, np.split(order, cuts)


def clusters(p, tol):
    """single-linkage clusters of a small point set"""
    n = len(p)
    d = np.linalg.norm(p[:, None, :] - p[None, :, :], axis=2) < tol
    lab = -np.ones(n, dtype=int)
    k = 0
    for i in range(n):
        if lab[i] >= 0:
            continue
        stack = [i]
        lab[i] = k
        while stack:
            a = stack.pop()
            for b in np.nonzero(d[a] & (lab < 0))[0]:
                lab[b] = k
                stack.append(b)
        k += 1
    return [np.nonzero(lab == c)[0] for c in range(k)]


def stations(v, tol):
    """ring centres of a swept tube, from the card end (greatest z) to the cable end, and the rings' mean radius"""
    rings = clusters(v, tol)
    c = np.array([v[r].mean(0) for r in rings])
    rr = np.array([np.linalg.norm(v[r] - v[r].mean(0), axis=1).max() for r in rings])
    order = np.argsort(-c[:, 2])
    return c[order], float(np.median(rr))


def bvh_of(objs):
    vs, fs, n = [], [], 0
    for o in objs:
        v = site_co(o)
        o.data.calc_loop_triangles()
        t = np.empty(len(o.data.loop_triangles) * 3, dtype=np.int64)
        o.data.loop_triangles.foreach_get('vertices', t)
        vs.append(v)
        fs.append(t.reshape(-1, 3) + n)
        n += len(v)
    v, f = np.concatenate(vs), np.concatenate(fs)
    return BVHTree.FromPolygons([Vector(p) for p in v.tolist()], f.tolist(), epsilon=0.0)


def ray(tree, origin, direction, dist=10.0):
    hit = tree.ray_cast(Vector(origin), Vector(direction), dist)
    return None if hit[0] is None else np.array(hit[0])


def measure(N, ex):
    """Everything the kit attaches to, from copper-hardware.glb (site cm)."""
    M = {'heads': [(k, float(x)) for k, x in N['HEADS']]}
    head_of = lambda x: min(M['heads'], key=lambda h: abs(h[1] - x))
    card = site_co(ex['Physical 0.006'])
    M['card'] = {'rear': float(card[:, 2].min()), 'front': float(card[:, 2].max()), 'top': float(card[:, 1].max()), 'bottom': float(card[:, 1].min())}
    mid = (M['card']['top'] + M['card']['bottom']) / 2
    rear = card[card[:, 2] < M['card']['rear'] + 1e-3]
    M['card']['half'] = float(min(np.ptp(rear[np.abs(rear[:, 0] - hx) < 2.0][:, 0]) / 2 for _, hx in M['heads']))    # the card's half width at its rear edge
    if abs(M['card']['top'] - N['CARD_TOP']) > 1e-3:
        FAIL.append(f'card top measured {M["card"]["top"]:.4f}, build-links CARD_TOP {N["CARD_TOP"]}')

    # --- the twinax pairs: conductor tubes (two a pair), the closed tape tube, the drain, the three old solder blobs
    v, isl = islands(ex['Twinax conductor copper'])
    tubes = []
    for i in isl:
        if len(i) < 40:
            continue                              # the stripped ends' struts
        c, r = stations(v[i], 0.05)
        tubes.append((c, r))
    pairs, used = [], set()
    for a in range(len(tubes)):
        if a in used:
            continue
        ca = tubes[a][0]
        b = min((b for b in range(len(tubes)) if b != a and b not in used and len(tubes[b][0]) == len(ca)),
                key=lambda b: np.linalg.norm(tubes[b][0][0] - ca[0]))
        used |= {a, b}
        cb = tubes[b][0]
        d = np.linalg.norm(cb - ca, axis=1)
        if d.max() - d.min() > 2e-3 or d.mean() > 0.09:
            FAIL.append(f'conductor tubes at {ca[0].round(3).tolist()} do not pair (spacing {d.min():.4f} to {d.max():.4f})')
        c = (ca + cb) / 2
        kind, hx = head_of(c[0][0])
        pairs.append({'kind': kind, 'hx': hx, 'pts': c, 'diel': float(d.mean() / 2), 'cond': (tubes[a][1] + tubes[b][1]) / 2,
                      's': 1 if c[0][1] > mid else -1, 'x': float(c[0][0]), 'end': c[-1].copy()})
    v, isl = islands(ex['Twinax foil shield'])
    for i in isl:
        if len(i) < 150:
            continue                              # the opened tape near the card
        c, _ = stations(v[i], 0.1)
        p = min(pairs, key=lambda p: np.linalg.norm(p['end'][:2] - c[-1][:2]))
        ring = v[i][clusters(v[i], 0.1)[int(np.argmin([v[i][r].mean(0)[2] for r in clusters(v[i], 0.1)]))]]
        oy = c[-1][1] - p['end'][1]               # the tape's centre sits this far to the drain's side of the pair's
        p['tape_env'] = (float(np.ptp(ring[:, 0]) / 2), float(np.ptp(ring[:, 1]) / 2), float(abs(oy)))
        t = np.gradient(c, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        r = np.cross(t, UP)
        r /= np.linalg.norm(r, axis=1)[:, None]
        vv = np.cross(r, t)
        extra = c - vv * oy
        keep = [q for q in extra if np.abs(p['pts'][:, 2] - q[2]).min() > 0.04]
        allp = np.concatenate([p['pts'], np.array(keep)]) if keep else p['pts']
        p['pts'] = allp[np.argsort(-allp[:, 2])]
    v, isl = islands(ex['Tinned drain wire'])
    for i in isl:
        if len(i) < 40:
            continue
        c, r = stations(v[i], 0.05)
        p = min(pairs, key=lambda p: np.linalg.norm(p['end'][:2] - c[-1][:2]) + abs(p['end'][2] - c[-1][2]))
        p['drain_r'] = r
        p['drain_y'] = float(abs(c[-1][1] - p['end'][1]))
    v, isl = islands(ex['Solder fillet'])
    blobs = [(v[i].mean(0), v[i].min(0), v[i].max(0)) for i in isl]
    for p in pairs:
        mine = [b for b in blobs if (b[0][1] > mid) == (p['s'] > 0) and abs(b[0][0] - p['x']) < 3.2 * p['diel']]
        near = [b for b in mine if abs(b[0][0] - p['x']) < 1.2 * p['diel']]
        gnd = [b for b in mine if abs(b[0][0] - p['x']) > 1.5 * p['diel'] and abs(b[0][0] - p['hx']) < abs(p['x'] - p['hx'])]
        if len(near) != 2 or len(gnd) != 1 or 'drain_r' not in p or 'tape_env' not in p:
            FAIL.append(f'pair at x {p["x"]:.3f} face {p["s"]}: {len(near)} + {len(gnd)} solder blobs, drain {"drain_r" in p}, tape {"tape_env" in p}')
            continue
        p['pads'] = sorted(near, key=lambda b: b[0][0])                      # the two conductors' blobs: -x, +x
        p['gpad'] = gnd[0]
    M['pairs'] = pairs

    # --- the cables: the closed jacket stubs (black, and the AEC's purple), the half-shell boots
    cables = []
    for name in ('Molded black cable boot.001', 'Purple LSZH jacket (Credo AEC)'):
        v, isl = islands(ex[name], weld=1e-4)
        boots = []
        for i in isl:
            lo, hi = v[i].min(0), v[i].max(0)
            sz = hi - lo
            if abs(sz[0] - sz[1]) < 0.01 and sz[2] > 0.5:            # a whole round stub
                kind, hx = head_of((lo[0] + hi[0]) / 2)
                cables.append({'kind': kind, 'hx': hx, 'cx': float((lo[0] + hi[0]) / 2), 'cy': float((lo[1] + hi[1]) / 2), 'jr': float(sz[0] / 2),
                               'z_end': float(lo[2]), 'z_stub': float(hi[2]), 'purple': name.startswith('Purple')})
            elif sz[2] > 1.0:
                boots.append((lo, hi))
        M.setdefault('_boots', []).extend(boots)
    for c in cables:
        b = [(lo, hi) for lo, hi in M['_boots'] if abs((lo[0] + hi[0]) / 2 - c['cx']) < 0.02]
        if not b:
            FAIL.append(f'cable at x {c["cx"]:.3f}: no boot found')
            continue
        c['r0'] = float(max((hi[0] - lo[0]) / 2 for lo, hi in b))
        c['boot_z'] = (float(max(hi[2] for lo, hi in b)), float(min(lo[2] for lo, hi in b)))
        c['pairs'] = [p for p in pairs if abs(p['end'][0] - c['cx']) < c['jr'] and p['hx'] == c['hx']]
        # where the pairs have come together into the cable's round pack: the site's routes reach their pack places at one
        # station and wander again behind it, so the place is found as the z where the pairs stand widest apart
        paths = [Path(p['pts'], 24) for p in c['pairs']]
        best = (0.0, None)
        centre = np.array([c['cx'], c['cy']])
        pack_r = max(np.linalg.norm(p['end'][:2] - centre) for p in c['pairs'])          # the pack's radius, at the far end
        z_card = max(p['pts'][0][2] for p in c['pairs'])
        for z in np.arange(z_card - 1.0, z_card - 2.2, -0.01):
            cs = np.array([pa.at([pa.s_at_z(z)])[0][:2] for pa in paths])
            dd = np.linalg.norm(cs[:, None, :] - cs[None, :, :], axis=2) + np.eye(len(cs)) * 9
            if np.linalg.norm(cs - centre, axis=1).max() < pack_r * 1.05 and dd.min() > best[0]:
                best = (float(dd.min()), float(z))
        if best[1] is None:
            FAIL.append(f'cable at x {c["cx"]:.3f}: the pairs never come into a pack')
            continue
        c['z_pack'], c['pack_spacing'] = round(best[1], 3), round(best[0], 4)
        for p in c['pairs']:
            p['z_pack'] = c['z_pack']
    M['cables'] = sorted(cables, key=lambda c: c['cx'])
    del M['_boots']

    # --- each head's backshell lower half and die-cast lower case
    v, isl = islands(ex['Molded black backshell'], weld=1e-4)
    tree_bs = bvh_of([ex['Molded black backshell']])
    tree_case = bvh_of([ex['Satin die-cast zinc']])
    M['shell'] = {}
    for i in isl:
        lo, hi = v[i].min(0), v[i].max(0)
        if hi[1] > 1.5:
            continue                               # the lifted upper half
        kind, hx = head_of((lo[0] + hi[0]) / 2)
        cy, zc = hi[1], (lo[2] + hi[2]) / 2
        floor = ray(tree_bs, (hx, cy - 0.05, zc), (0, -1, 0))
        wall = ray(tree_bs, (hx, cy - 0.1, zc), (1, 0, 0))
        M['shell'][kind] = {'hx': hx, 'bs_x': (float(lo[0]), float(hi[0])), 'bs_y': (float(lo[1]), float(hi[1])), 'bs_z': (float(hi[2]), float(lo[2])),
                            'bs_floor': float(floor[1]), 'bs_inner': float(wall[0] - hx)}
    if len(M['shell']) != len(M['heads']):
        FAIL.append(f'backshell lower halves found for {sorted(M["shell"])}')
    bz = (max(N['BACKSHELL']), min(N['BACKSHELL']))
    for kind, s in M['shell'].items():
        if abs(s['bs_z'][0] - bz[0]) > 2e-3 or abs(s['bs_z'][1] - bz[1]) > 2e-3 or abs((s['bs_x'][1] - s['bs_x'][0]) - N['BACKSHELL_W']) > 2e-3:
            FAIL.append(f'{kind} backshell measured {s["bs_z"]} {s["bs_x"]}, build-links {N["BACKSHELL"]} {N["BACKSHELL_W"]}')
    cz = site_co(ex['Satin die-cast zinc'])
    for kind, hx in M['heads']:
        m = cz[np.abs(cz[:, 0] - hx) < 2.0]
        M['shell'][kind]['case_x'] = (float(m[:, 0].min()), float(m[:, 0].max()))
        M['shell'][kind]['case_z'] = (float(m[:, 2].max()), float(m[:, 2].min()))
        M['shell'][kind]['case_y'] = (float(m[:, 1].min()), float(m[:, 1].max()))
        if abs((M['shell'][kind]['case_x'][1] - M['shell'][kind]['case_x'][0]) - N['OSFP_W']) > 2e-3:
            FAIL.append(f'{kind} lower case width measured {M["shell"][kind]["case_x"]}, build-links OSFP_W {N["OSFP_W"]}')
    # the floor screws: the flat tops of the old slotted heads (round caps lying level, low in the case)
    v, isl = islands(ex['Machined edge highlights.001'])
    M['screws'] = []
    for i in isl:
        if len(i) < 24:
            continue
        lo, hi = v[i].min(0), v[i].max(0)
        sz = hi - lo
        if sz[1] < 1e-4 and abs(sz[0] - sz[2]) < 2e-3 and sz[0] < 0.2 and hi[1] < 0.5:
            c = (lo + hi) / 2
            floor = ray(tree_case, (c[0] + sz[0], c[1] + 0.2, c[2]), (0, -1, 0))
            M['screws'].append({'x': float(c[0]), 'z': float(c[2]), 'top': float(c[1]), 'r': float(sz[0] / 2), 'floor': float(floor[1]), 'head': head_of(c[0])[0]})
    M['screws'] = [s for k, s in enumerate(M['screws']) if not any(abs(s['x'] - t['x']) < 1e-3 and abs(s['z'] - t['z']) < 1e-3 and t['top'] > s['top'] for t in M['screws'])]
    # the latch pockets: flat dark boxes on the walls' outer faces
    v, isl = islands(ex['Recessed mechanical seams.001'], weld=1e-4)
    M['pockets'] = []
    for i in isl:
        lo, hi = v[i].min(0), v[i].max(0)
        sz = hi - lo
        if sz[0] < 0.03 and 0.3 < sz[2] < 0.8 and 0.1 < sz[1] < 0.25 and hi[1] < 1.0:
            kind, hx = head_of((lo[0] + hi[0]) / 2)
            if abs(abs((lo[0] + hi[0]) / 2 - hx) - N['OSFP_W'] / 2) < 0.02:
                M['pockets'].append({'head': kind, 'hx': hx, 'side': 1 if lo[0] > hx else -1, 'y': (float(lo[1]), float(hi[1])), 'z': (float(hi[2]), float(lo[2])),
                                     'x': (float(lo[0]), float(hi[0]))})
    return M


# ---------------------------------------------------------------------------------------------------------------------
# geometry helpers (site cm; every part is a closed solid, turned outward by the sign of its volume)
# ---------------------------------------------------------------------------------------------------------------------
class Kit:
    def __init__(self):
        self.buf = {}          # (piece, material) -> [verts list, faces list, count]
        self.parts = []        # one record per added solid

    def add(self, piece, mat, name, verts, faces, head='', group=None):
        verts = np.asarray(verts, dtype=float)
        faces = [tuple(int(i) for i in f) for f in faces]
        # closed and consistently wound: every directed edge once, its reverse once
        edges = {}
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]):
                edges[(a, b)] = edges.get((a, b), 0) + 1
        bad = sum(1 for (a, b), n in edges.items() if n != 1 or edges.get((b, a), 0) != 1)
        if bad:
            FAIL.append(f'{piece}/{name}: not a closed, consistently wound solid ({bad} edges)')
        vol = 0.0
        for f in faces:
            p0 = verts[f[0]]
            for a, b in zip(f[1:], f[2:]):
                vol += float(np.dot(p0, np.cross(verts[a], verts[b])))
        if vol < 0:
            faces = [f[::-1] for f in faces]
        tris = sum(len(f) - 2 for f in faces)
        b = self.buf.setdefault((piece, mat), [[], [], 0])
        b[0].append(verts)
        b[1].extend(tuple(i + b[2] for i in f) for f in faces)
        b[2] += len(verts)
        self.parts.append({'piece': piece, 'material': mat, 'name': name, 'head': head, 'group': group or name, 'tris': tris,
                           'lo': verts.min(0), 'hi': verts.max(0), 'verts': verts, 'faces': faces, 'volume_mm3': abs(vol) / 6 * 1000})

    def tris(self, piece=None):
        return sum(p['tris'] for p in self.parts if piece in (None, p['piece']))


KIT = Kit()


def bm_solid(verts, faces, bevel=0.0, seg=2, angle=30.0):
    """a solid through bmesh: outward normals, and a bevel on every edge sharper than angle"""
    bm = bmesh.new()
    vs = [bm.verts.new(tuple(v)) for v in verts]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bevel:
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > rad(angle)]
        bmesh.ops.bevel(bm, geom=es, offset=bevel, offset_type='OFFSET', segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    bm.verts.index_update()
    v = np.array([p.co[:] for p in bm.verts])
    f = [tuple(p.index for p in face.verts) for face in bm.faces]
    bm.free()
    return v, f


def box(lo, hi, bevel=0.0, seg=2):
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return bm_solid(v, f, bevel, seg)


def prism(outline, axis, a0, a1, bevel=0.0, seg=2, angle=30.0):
    """an outline extruded along an axis: 'z' takes (x, y) points, 'x' takes (z, y), 'y' takes (x, z)"""
    n = len(outline)
    put = {'z': lambda p, a: (p[0], p[1], a), 'x': lambda p, a: (a, p[1], p[0]), 'y': lambda p, a: (p[0], a, p[1])}[axis]
    v = [put(p, a0) for p in outline] + [put(p, a1) for p in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    return bm_solid(v, f, bevel, seg, angle)


def round_poly(pts, r, seg=3, closed=False):
    """a polyline with every corner rounded to radius r (less where the legs are short)"""
    pts = [np.array(p, dtype=float) for p in pts]
    n = len(pts)
    out = []
    for k in range(n):
        if not closed and k in (0, n - 1):
            out.append(pts[k])
            continue
        p, a, b = pts[k], pts[k - 1], pts[(k + 1) % n]
        da, db = a - p, b - p
        la, lb = np.linalg.norm(da), np.linalg.norm(db)
        if la < 1e-9 or lb < 1e-9:
            out.append(p)
            continue
        da, db = da / la, db / lb
        ang = math.acos(max(-1.0, min(1.0, float(np.dot(da, db)))))
        if ang > pi - 0.05 or r <= 0:
            out.append(p)
            continue
        t = min(r / math.tan(ang / 2), la * 0.45, lb * 0.45)
        p1, p2 = p + da * t, p + db * t
        for s in range(seg + 1):
            u = s / seg
            out.append(p1 * (1 - u) ** 2 + p * 2 * u * (1 - u) + p2 * u ** 2)
    return out


def lathe(cx, cy, profile, n=48, rfun=None):
    """a closed (z, r) profile turned about the axis through (cx, cy) along z; a point with r = 0 is one vertex"""
    verts, rings = [], []
    th = np.arange(n) * 2 * pi / n
    for z, r in profile:
        if r < 1e-9:
            rings.append([len(verts)])
            verts.append((cx, cy, z))
        else:
            rr = rfun(th, z, r) if rfun else np.full(n, r)
            rings.append(list(range(len(verts), len(verts) + n)))
            verts.extend(zip((cx + rr * np.cos(th)).tolist(), (cy + rr * np.sin(th)).tolist(), [z] * n))
    faces = []
    m = len(profile)
    for i in range(m):
        a, b = rings[i], rings[(i + 1) % m]
        if len(a) == 1 and len(b) == 1:
            continue
        for k in range(n):
            k2 = (k + 1) % n
            if len(a) == 1:
                faces.append((a[0], b[k2], b[k]))
            elif len(b) == 1:
                faces.append((a[k], a[k2], b[0]))
            else:
                faces.append((a[k], a[k2], b[k2], b[k]))
    return np.array(verts), faces


def catmull(pts, per=24):
    """a centripetal Catmull-Rom curve through the points, densely sampled"""
    p = [np.array(q, dtype=float) for q in pts]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        t0 = 0.0
        t1 = t0 + max(np.linalg.norm(p1 - p0), 1e-9) ** 0.5
        t2 = t1 + max(np.linalg.norm(p2 - p1), 1e-9) ** 0.5
        t3 = t2 + max(np.linalg.norm(p3 - p2), 1e-9) ** 0.5
        for s in range(per):
            t = t1 + (t2 - t1) * s / per
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    out.append(p[-2])
    return np.array(out)


class Path:
    """a curve by arc length, with the site's own frame: right = tangent x up, v = right x tangent"""
    def __init__(self, pts, per=24, dense=None):
        self.p = dense if dense is not None else catmull(pts, per)
        d = np.linalg.norm(np.diff(self.p, axis=0), axis=1)
        self.s = np.concatenate([[0.0], np.cumsum(d)])
        self.len = float(self.s[-1])

    def at(self, s):
        s = np.atleast_1d(np.asarray(s, dtype=float))
        return np.stack([np.interp(s, self.s, self.p[:, k]) for k in range(3)], 1)

    def frames(self, s, h=0.004):
        s = np.atleast_1d(np.asarray(s, dtype=float))
        c = self.at(s)
        t = self.at(np.minimum(s + h, self.len)) - self.at(np.maximum(s - h, 0.0))
        t /= np.linalg.norm(t, axis=1)[:, None]
        r = np.cross(t, UP)
        r /= np.linalg.norm(r, axis=1)[:, None]
        return c, t, r, np.cross(r, t)

    def s_at_z(self, z):
        """arc length where the curve (running toward -z) reaches z"""
        return float(np.interp(-z, -self.p[:, 2], self.s))


def sweep(c, r, v, rings, caps=True, diag=False):
    """rings (J, K, 2) of (along right, along v) offsets set on the frames: a tube with flat end caps.
    diag: split each quad along its second diagonal (the spiral tape, whose columns lean)."""
    rings = np.asarray(rings, dtype=float)
    if rings.ndim == 2:
        rings = np.repeat(rings[None], len(c), 0)
    J, K = rings.shape[:2]
    verts = (c[:, None, :] + rings[:, :, 0:1] * r[:, None, :] + rings[:, :, 1:2] * v[:, None, :]).reshape(-1, 3)
    faces = []
    for j in range(J - 1):
        a = j * K
        for k in range(K):
            k2 = (k + 1) % K
            if diag > 0:                                   # columns lean with the turn: split along the short diagonal
                faces.append((a + k, a + K + k, a + k2))
                faces.append((a + k2, a + K + k, a + K + k2))
            elif diag < 0:
                faces.append((a + k, a + K + k, a + K + k2))
                faces.append((a + k, a + K + k2, a + k2))
            else:
                faces.append((a + k, a + K + k, a + K + k2, a + k2))
    if caps:
        faces.append(tuple(range(K)))
        faces.append(tuple(range((J - 1) * K + K - 1, (J - 1) * K - 1, -1)))
    return verts, faces


def twisted_tube(cx, cy, zs, cols, radii, n, tw, r_in):
    """A tube along z whose outer columns climb round it as a helix (tw columns a station; cols and radii give each
    column's place on the round of n and its radius, so a lap step or strand ridges follow the helix), with a plain bore
    and flat end walls. One closed solid."""
    zs = np.asarray(zs, dtype=float)
    J, K = len(zs), len(cols)
    cc = np.stack([np.full(J, cx), np.full(J, cy), zs], 1)
    ex_, ey_ = np.repeat([[1.0, 0.0, 0.0]], J, 0), np.repeat([[0.0, 1.0, 0.0]], J, 0)
    outer = np.empty((J, K, 2))
    for j in range(J):
        a = (np.asarray(cols) + j * tw) * 2 * pi / n
        outer[j] = np.stack([radii * np.cos(a), radii * np.sin(a)], 1)
    vo, fo = sweep(cc, ex_, ey_, outer, caps=False, diag=1 if tw > 0 else -1)
    vi, fi = sweep(cc[[0, -1]], ex_[:2], ey_[:2], circle(r_in, n), caps=False)
    f = list(fo) + [tuple(len(vo) + i for i in q[::-1]) for q in fi]
    for j, ji, flip in ((0, 0, False), (J - 1, 1, True)):
        near = lambda k: len(vo) + ji * n + int(math.floor(cols[k] + j * tw + 0.5)) % n      # the bore's vertex nearest in angle
        for k in range(K):
            k2 = (k + 1) % K
            q = (j * K + k, j * K + k2, near(k2), near(k)) if near(k) != near(k2) else (j * K + k, j * K + k2, near(k))
            f.append(q[::-1] if flip else q)
    return np.concatenate([vo, vi]), f


def circle(r, n, phase=0.0):
    a = phase + np.arange(n) * 2 * pi / n
    return np.stack([r * np.cos(a), r * np.sin(a)], 1)


def wire(path_pts, r, n=12, chamfer=0.0, per=10, dense=None, ds=0.02):
    """a round wire along a curve through the points, flat ends with a small chamfer"""
    pa = Path(path_pts, per, dense)
    nst = max(2, int(math.ceil(pa.len / ds)))
    s = np.linspace(0.0, pa.len, nst + 1)
    if chamfer:
        s = np.concatenate([[0.0, chamfer], s[(s > chamfer * 1.5) & (s < pa.len - chamfer * 1.5)], [pa.len - chamfer, pa.len]])
    scale = np.ones(len(s))
    if chamfer:
        scale[0] = scale[-1] = max(0.2, 1 - chamfer / r)
    c, t, rr, vv = pa.frames(s)
    ring = circle(r, n)
    return sweep(c, rr, vv, ring[None] * scale[:, None, None])


def pair_hull(diel, drain_r, drain_y, t, n):
    """The tape's section over two insulated conductors and the drain: the convex hull of the three circles, grown by
    the tape's thickness, as n points spaced by equal turning (none wasted on the flats), with outward normals.
    Coordinates: (along right, along v) with the drain toward +v."""
    cir = [((-diel, 0.0), diel + t), ((diel, 0.0), diel + t), ((0.0, drain_y), drain_r + t)]
    m = 1440
    a = np.linspace(0, 2 * pi, m, endpoint=False)
    d = np.stack([np.cos(a), np.sin(a)], 1)
    sup = np.stack([d @ np.array(c) + r for c, r in cir], 1)
    which = sup.argmax(1)
    pts = np.array([np.array(cir[w][0]) + cir[w][1] * d[i] for i, w in enumerate(which)])
    # the outline by a measure of length plus turning (0.02 cm a radian): even steps along the flats, enough on the arcs
    seg = np.linalg.norm(np.roll(pts, -1, axis=0) - pts, axis=1) + 0.02 * 2 * pi / m
    cum = np.concatenate([[0.0], np.cumsum(seg)])

    def at(u):
        """points and outward normals at u (turns of the outline, any real number)"""
        q = (np.asarray(u, dtype=float) % 1.0) * cum[-1]
        i = np.clip(np.searchsorted(cum, q, side='right') - 1, 0, m - 1)
        f = ((q - cum[i]) / seg[i])[:, None]
        j = (i + 1) % m
        nn = d[i] * (1 - f) + d[j] * f
        return pts[i] * (1 - f) + pts[j] * f, nn / np.linalg.norm(nn, axis=1)[:, None]
    return at


def mound(x0, y0, sgn, za, zb, w, h, nx=9, nz=11, pu=2.4, pe=0.7):
    """A reflowed solder bead on a pad: h high on its centre line, +-w wide, rounded across and along, flat underneath.
    sgn: +1 on the card's top face, -1 on its bottom. The wire it wets is a separate part and comes out of its rear."""
    verts = []
    for iv in range(nz):
        vv = iv / (nz - 1)
        e = (1 - abs(2 * vv - 1) ** 3) ** 0.6 if 0 < iv < nz - 1 else 0.0
        ww = w * (0.5 + 0.5 * e ** 0.5)
        for iu in range(nx):
            u = -1 + 2 * iu / (nx - 1)
            hh = h * e * (1 - abs(u) ** pu) ** pe if abs(u) < 1 else 0.0
            verts.append((x0 + u * ww, y0 + sgn * hh, za + (zb - za) * vv))
    faces = []
    for iv in range(nz - 1):
        for iu in range(nx - 1):
            a = iv * nx + iu
            faces.append((a, a + 1, a + nx + 1, a + nx))
    rim = list(range(nx)) + [iv * nx + nx - 1 for iv in range(1, nz)] + [(nz - 1) * nx + iu for iu in range(nx - 2, -1, -1)] + [iv * nx for iv in range(nz - 2, 0, -1)]
    faces.append(tuple(reversed(rim)))
    return np.array(verts), faces


def strip_zy(line, t, x0, x1, bevel=0.004):
    """sheet metal: a (z, y) centre line given thickness t, extruded from x0 to x1"""
    line = [np.array(p, dtype=float) for p in line]
    left, right = [], []
    for k, p in enumerate(line):
        d = line[min(k + 1, len(line) - 1)] - line[max(k - 1, 0)]
        d /= np.linalg.norm(d)
        nrm = np.array([-d[1], d[0]])
        left.append(p + nrm * t / 2)
        right.append(p - nrm * t / 2)
    return prism(left + right[::-1], 'x', x0, x1, bevel, 2, 50.0)


# ---------------------------------------------------------------------------------------------------------------------
# piece 1: the twinax pairs and their termination on the card
# ---------------------------------------------------------------------------------------------------------------------
def build_twinax(M, N):
    card = M['card']
    clear = []
    for p in M['pairs']:
        s, kind, head = p['s'], p['kind'], p['kind']
        diel, cond, dr, dy = p['diel'], p['cond'], p['drain_r'], p['drain_y']
        face = card['top'] if s > 0 else card['bottom']
        pa = Path(p['pts'], 24)
        p['path'] = pa
        # --- the shield tape: a spiral wrap, its overlap a step that climbs the pair
        n = CH['tape_n']
        outline = pair_hull(diel, dr, dy, CH['tape_t'], n)
        s0, s1 = CH['strip_tape'], pa.s_at_z(p['z_pack'] - CH['wrap_lead'] - 0.08)     # the tape runs on into the overall wrap
        J = max(8, int(round((s1 - s0) / CH['tape_ds'])))
        ss = np.linspace(s0, s1, J + 1)
        c, t, r, v = pa.frames(ss)
        rings = np.empty((J + 1, n + 1, 2))
        off = CH['tape_step'] * np.arange(n + 1) / n
        for j in range(J + 1):
            q, nn = outline(((np.arange(n + 1) % n) + j * CH['tape_pitch_steps']) / n)
            rings[j] = q + nn * off[:, None]
        rings[:, :, 1] *= s                                         # the drain lies away from the card
        verts, faces = sweep(c, r, v, rings, diag=True)
        KIT.add(P_TWINAX, TAPE, 'pair shield tape', verts, faces, head, 'twinax pairs')
        # --- the two insulated conductors, bared of tape for the last 1.6 mm, and their stripped ends on the pads
        si = np.array([0.0, 0.004, 0.04, s0 + 0.05])
        c, t, r, v = pa.frames(si)
        c0, t0, r0, v0 = (a[0] for a in pa.frames([0.0]))
        y_wire = face + s * (0.005 + CH['pad_gap'] + cond)
        for k, sx in enumerate((-1, 1)):
            scale = np.ones(len(si))
            scale[0] = 1 - 0.004 / diel
            ring = circle(diel, 24)[None] * scale[:, None, None] + np.array([sx * diel, 0.0])
            verts, faces = sweep(c, r, v, ring)
            KIT.add(P_TWINAX, INSUL, 'pair insulation', verts, faces, head, 'twinax pairs')
            blob = p['pads'][k]
            zc = float(blob[0][2])
            a = c0 + r0 * sx * diel
            l1 = np.array([blob[0][0], y_wire, zc - CH['cond_flat'][0]])
            l2 = np.array([blob[0][0], y_wire, zc + CH['cond_flat'][1]])
            d = l1[2] - a[2]
            u = np.linspace(0, 1, 13)[:, None]
            h0, h1 = a - t0 * d * 0.45, l1 - np.array([0, 0, d * 0.45])
            bez = a * (1 - u) ** 3 + 3 * h0 * u * (1 - u) ** 2 + 3 * h1 * u ** 2 * (1 - u) + l1 * u ** 3
            line = np.concatenate([[a + t0 * 0.03], bez, [l2]])
            p.setdefault('cond_lines', []).append(line)
            verts, faces = wire(None, cond, 24, 0.003, dense=line, ds=0.025)
            KIT.add(P_TWINAX, COPPER, 'stripped conductor', verts, faces, head, 'terminations')
            verts, faces = mound(blob[0][0], face + s * 0.0045, s, zc - 0.075, zc + 0.062, min(0.0175, cond + 0.0075), 2 * cond + 0.005)
            KIT.add(P_TWINAX, SOLDER, 'conductor solder fillet', verts, faces, head, 'terminations')
        # --- the drain: out of the tape's end, forward between the insulations, then down to its ground pad
        g = p['gpad'][0]
        sg = 1.0 if g[0] > p['x'] else -1.0
        y_dr = face + s * (0.005 + CH['pad_gap'] + dr)
        along = pa.at([s0 + 0.04, s0 - 0.04, 0.035]) + np.array([0, s * dy, 0])
        zr = card['rear']
        free = [along[-1] + np.array([sg * 0.004, 0, 0.02]),
                np.array([p['x'] + sg * 0.03, face + s * (diel * 2 + 0.004), zr - 0.005]),
                np.array([p['x'] + sg * (abs(g[0] - p['x']) * 0.75), face + s * (diel * 1.75), zr + 0.022]),
                np.array([g[0], face + s * (diel * 1.05), zr + 0.048]),
                np.array([g[0], y_dr, g[2] - 0.035]), np.array([g[0], y_dr, g[2] + 0.02])]
        dline = catmull(list(along) + free, 10)
        verts, faces = wire(None, dr, 24, 0.003, dense=dline, ds=0.03)
        KIT.add(P_TWINAX, DRAINW, 'drain wire', verts, faces, head, 'terminations')
        verts, faces = mound(g[0], face + s * 0.0045, s, g[2] - 0.062, g[2] + 0.062, 0.024, 2 * dr + 0.005)
        KIT.add(P_TWINAX, SOLDER, 'drain solder fillet', verts, faces, head, 'terminations')
        # the drain may not cut through its pair's stripped conductors
        for line in p['cond_lines']:
            dmin = np.linalg.norm(dline[:, None, :] - line[None, :, :], axis=2).min()
            clear.append(dmin - dr - cond)
    M['drain_clear_mm'] = round(min(clear) * 10, 3)
    if min(clear) < 0:
        FAIL.append(f'a drain wire passes through a stripped conductor ({min(clear) * 10:.3f} mm)')

    # --- the ground bar on each face of each card: a stamped strip pressed on the tape ends, three arms to the card
    for kind, hx in M['heads']:
        for s in (1, -1):
            ps = [p for p in M['pairs'] if p['hx'] == hx and p['s'] == s]
            if not ps:
                continue
            face = card['top'] if s > 0 else card['bottom']
            z0, z1 = card['rear'] + CH['bar_z'][0], card['rear'] + CH['bar_z'][1]
            tops = []
            for p in ps:
                c = p['path'].at([p['path'].s_at_z(z0), p['path'].s_at_z(z1)])
                tops.append(max(s * (c[:, 1] - face)) + p['drain_y'] + p['drain_r'] + CH['tape_t'] + CH['tape_step'])
            yb = face + s * (max(tops) + CH['bar_t'] / 2)                   # the bar's mid plane
            half = max(abs(p['x'] - hx) + 2 * p['diel'] + CH['tape_t'] for p in ps)
            xa = half + 0.02 + CH['arm_w'] / 2                              # the outer arms' centre
            if xa + CH['arm_w'] / 2 + 0.022 > card['half']:
                FAIL.append(f'{kind} ground bar arm at {xa:.3f} runs off the card')
            t = CH['bar_t']
            v, f = box((hx - xa - CH['arm_w'] / 2, yb - t / 2, z0), (hx + xa + CH['arm_w'] / 2, yb + t / 2, z1), 0.004)
            KIT.add(P_TWINAX, GBAR, 'ground bar', v, f, kind, 'ground bars')
            yf = face + s * (0.004 + t / 2)
            zf0, zf1 = card['rear'] + CH['foot'][0], card['rear'] + CH['foot'][1]
            line = round_poly([(z1, yb), (z1 + 0.035, yb), (zf0 - 0.02, yf), (zf1, yf)], 0.03, 3)
            for xc in (-xa, 0.0, xa):
                v, f = strip_zy(line, t, hx + xc - CH['arm_w'] / 2, hx + xc + CH['arm_w'] / 2)
                KIT.add(P_TWINAX, GBAR, 'ground bar arm', v, f, kind, 'ground bars')
                lo = (hx + xc - CH['arm_w'] / 2 - 0.022, min(face - s * 0.001, face + s * 0.004), zf0 - 0.012)
                hi = (hx + xc + CH['arm_w'] / 2 + 0.022, max(face - s * 0.001, face + s * 0.004), zf1 + 0.012)
                v, f = box(lo, hi, 0.0015, 1)
                KIT.add(P_TWINAX, LAND, 'ground bar land', v, f, kind, 'ground bars')
                v, f = mound(hx + xc, face + s * 0.0035, s, zf0 - 0.008, zf1 + 0.012, CH['arm_w'] / 2 + 0.016, t * 0.8, 9, 9, 6.0, 1.0)
                KIT.add(P_TWINAX, SOLDER, 'ground bar solder fillet', v, f, kind, 'ground bars')
            M.setdefault('bars', []).append({'head': kind, 'face': s, 'y': round(yb, 4), 'x_arm': round(xa, 4)})


# ---------------------------------------------------------------------------------------------------------------------
# piece 2: each cable from its crimp in the backshell to its cut end
# ---------------------------------------------------------------------------------------------------------------------
def build_cable(M, N):
    for cb in M['cables']:
        kind, cx, cy, jr, r0 = cb['kind'], cb['cx'], cb['cy'], cb['jr'], cb['r0']
        sh = M['shell'][kind]
        zf, zr = sh['bs_z']                                   # the backshell's front and rear faces
        z_end = cb['z_end']
        z_j = zf + CH['strip_jacket']
        z_w = min(q['z_pack'] for q in M['cables'] if q['kind'] == kind) - CH['wrap_lead']     # one mouth line a plug
        r_w = jr - CH['jacket_wall'] - CH['braid_t']          # the overall wrap's outer radius
        reach = 0.0
        for p in cb['pairs']:
            q = p['path'].at([p['path'].s_at_z(z_w)])[0]
            reach = max(reach, float(np.hypot(q[0] - cx, q[1] - cy)) + 2 * p['diel'] + CH['tape_t'] + CH['tape_step'])
        if reach > r_w - CH['wrap_t']:
            FAIL.append(f'{kind} cable at {cx:.2f}: the pairs reach {reach:.4f}, the wrap\'s bore is {r_w - CH["wrap_t"]:.4f}')
        cb['pack_reach'] = round(reach, 4)
        jm = PURPLE if cb['purple'] else JACKET
        g = 'cable'
        # the jacket: a tube from its stripped end in the backshell to the cut
        c = 0.006
        prof = [(z_j, jr - c), (z_j - c, jr), (z_end + c, jr), (z_end, jr - c), (z_end, jr - CH['jacket_wall']), (z_j, jr - CH['jacket_wall'])]
        v, f = lathe(cx, cy, prof, 48)
        KIT.add(P_CABLE, jm, 'cable jacket', v, f, kind, g)
        # the braid, folded back over the jacket's end and held under the ferrule; the weave shows where it is bare
        fz0, fz1 = zf + CH['ferrule'][0], zf + CH['ferrule'][1]
        rb = jr + CH['braid_t']
        nb = 96                                               # 48 bundles a hand: 0.5 mm apart round the cable
        dz = 2 * pi * rb / nb                                 # one column a station: the bundles lie at 45 degrees
        zs_b = np.arange(z_j + 0.014, fz0 - 0.012 - dz * 0.5, -dz)
        for hand in (1, -1):
            v, f = twisted_tube(cx, cy, zs_b, np.arange(nb), rb + 0.010 * (np.arange(nb) % 2) - 0.004, nb, hand, rb - 0.008)
            KIT.add(P_CABLE, BRAID, 'braid weave', v, f, kind, g)
        prof = [(fz1 + 0.02, jr - 0.004), (fz1 + 0.02, rb), (fz0 - 0.03, rb), (fz0 - 0.03, rb - 0.004), (z_j + 0.012, rb - 0.004)]
        prof += [(z_j + 0.028, rb - 0.006), (z_j + 0.036, jr - 0.012), (z_j + 0.032, jr - CH['jacket_wall'] - 0.004), (z_j + 0.012, r_w),
                 (z_j - 0.05, r_w), (z_j - 0.05, jr - CH['jacket_wall'] + 0.004), (z_j + 0.004, jr - CH['jacket_wall'] + 0.004), (z_j + 0.004, jr - 0.004)]
        v, f = lathe(cx, cy, prof, 48)
        KIT.add(P_CABLE, BRAID, 'braid fold-back', v, f, kind, g)
        # the overall wrap and the filler it holds, where the pairs come out
        nw = 40
        zs_w = np.linspace(z_w, z_j - 0.04, max(4, int(round((z_w - z_j + 0.04) / 0.03))) + 1)
        v, f = twisted_tube(cx, cy, zs_w, np.arange(nw + 1) % nw, r_w - CH['tape_step'] + CH['tape_step'] * np.arange(nw + 1) / nw, nw, 1.5, r_w - CH['wrap_t'])
        KIT.add(P_CABLE, WRAP, 'overall wrap', v, f, kind, g)
        v, f = lathe(cx, cy, [(z_w - 0.02, 0), (z_w - 0.02, r_w - CH['wrap_t'] + 0.001), (z_j - 0.04, r_w - CH['wrap_t'] + 0.001), (z_j - 0.04, 0)], 48)
        KIT.add(P_CABLE, FILLER, 'filler at the strip', v, f, kind, g)
        # the crimp ferrule: round at its ends, pressed to a hexagon between them
        ro = rb + CH['ferrule_t'][0]
        af = rb + CH['ferrule_t'][1]
        L = fz0 - fz1

        def hexed(th, z, r):
            if r < ro - 1e-6:
                return np.full(len(th), r)
            u = (fz0 - z) / L
            k = min(1.0, max(0.0, (min(u, 1 - u) - 0.14) / 0.12))
            k = k * k * (3 - 2 * k)
            a = (th + pi / 6) % (pi / 3) - pi / 6
            return r * (1 - k) + np.minimum(r, af / np.cos(a)) * k
        us = [0.0, 0.02, 0.14, 0.18, 0.22, 0.26, 0.5, 0.74, 0.78, 0.82, 0.86, 0.98, 1.0]
        prof = [(fz0, rb + 0.008)] + [(fz0 - L * u, ro - (0.008 if u in (0.0, 1.0) else 0.0)) for u in us] + [(fz1, rb + 0.008), (fz1 + 0.012, rb - 0.002), (fz0 - 0.012, rb - 0.002)]
        v, f = lathe(cx, cy, prof, 72, hexed)
        KIT.add(P_CABLE, FERRULE, 'crimp ferrule', v, f, kind, g)
        cb['ferrule'] = {'z': (round(fz0, 4), round(fz1, 4)), 'r': round(ro, 4), 'across_flats': round(2 * af, 4)}
        # the strain-relief boot: a flange and a collar either side of the backshell's rear wall, a ribbed taper
        wt = CH['wall_t']
        zw0, zw1 = zr + wt, zr + 0.002                        # the rear wall's inner and outer faces
        rf = min(r0 + CH['boot_flange'][1], cy - sh['bs_floor'] - 0.002)
        rc = min(r0 + CH['boot_collar'][1], cy - sh['bs_floor'] - 0.002)
        z_tip = cb['boot_z'][1]
        Lb = zw1 - z_tip
        rb0, rtip = r0 + 0.025, jr + 0.045
        body = lambda d: rb0 + (rtip - rb0) * min(1.0, max(0.0, (d - CH['boot_collar'][0] - 0.03) / (Lb - CH['boot_collar'][0] - 0.06))) ** 0.85
        prof = [(zw0 + CH['boot_flange'][0], jr), (zw0 + CH['boot_flange'][0], rf), (zw0, rf), (zw0, r0), (zw1, r0), (zw1, rc), (zw1 - CH['boot_collar'][0], rc),
                (zw1 - CH['boot_collar'][0] - 0.03, body(CH['boot_collar'][0] + 0.03))]
        nr = CH['boot_ribs']
        d0 = CH['boot_collar'][0] + 0.16
        step = (Lb - d0 - 0.16) / (nr - 1)
        for i in range(nr):
            d = d0 + i * step
            core = max(jr + 0.026, body(d) - 0.07)
            prof += [(zw1 - d, body(d)), (zw1 - d - 0.012, core), (zw1 - d - 0.06, core), (zw1 - d - 0.072, body(d + 0.072))]
        prof += [(z_tip + 0.03, rtip), (z_tip, rtip - 0.022), (z_tip, jr)]
        prof = round_poly(prof, 0.012, 1, closed=True)
        v, f = lathe(cx, cy, [(float(z), float(r)) for z, r in prof], 48)
        KIT.add(P_CABLE, BOOT, 'strain-relief boot', v, f, kind, g)
        cb['boot'] = {'flange_r': round(rf, 4), 'neck_r': round(r0, 4), 'collar_r': round(rc, 4), 'tip_r': round(rtip, 4), 'z': (round(zw0 + CH['boot_flange'][0], 4), round(z_tip, 4))}
        cb['wall'] = (zw0, zw1)
        cb['wrap_mouth_z'] = round(z_w, 3)

        # the cut end: jacket (above), braid, wrap, filler, and every pair's tape, insulation, conductors and drain
        g = 'cable cut end'
        zi = z_end + 0.2
        v, f = lathe(cx, cy, [(z_end + 0.002, jr - CH['jacket_wall'] + 0.001), (zi, jr - CH['jacket_wall'] + 0.001), (zi, r_w - 0.001), (z_end + 0.002, r_w - 0.001)], 48)
        KIT.add(P_CABLE, BRAID, 'braid at the cut', v, f, kind, g)
        v, f = lathe(cx, cy, [(z_end + 0.003, r_w), (zi, r_w), (zi, r_w - CH['wrap_t']), (z_end + 0.003, r_w - CH['wrap_t'])], 48)
        KIT.add(P_CABLE, WRAP, 'overall wrap at the cut', v, f, kind, g)
        v, f = lathe(cx, cy, [(z_end + 0.006, 0), (z_end + 0.006, r_w - CH['wrap_t'] + 0.001), (zi, r_w - CH['wrap_t'] + 0.001), (zi, 0)], 48)
        KIT.add(P_CABLE, FILLER, 'filler at the cut', v, f, kind, g)
        # Where each pair shows in the cut: its measured place in the pack, lying level, as the site packs it. Where
        # those places overlap (the AEC's sixteen in two rings: the inner six stand 0.95 mm apart and are 1.2 mm wide)
        # the cut is packed again as a cable is laid up: rings of pairs lying round the centre, drains turned to
        # the gap between the rings. The cut is 5 mm behind the end of the light paths, so nothing rides these places.
        d0 = cb['pairs'][0]
        wid, flat, peak = 2 * (2 * d0['diel'] + CH['tape_t']), d0['diel'] + CH['tape_t'], d0['drain_y'] + d0['drain_r'] + CH['tape_t']
        ends = np.array([q['end'][:2] for q in cb['pairs']])
        clash = any(abs(ends[i][0] - ends[j][0]) < wid and abs(ends[i][1] - ends[j][1]) < 2 * flat for i in range(len(ends)) for j in range(i))
        place = [(q['end'][0], q['end'][1], 0.0, float(q['s'])) for q in cb['pairs']]            # x, y, turn of the lateral axis, drain side
        if clash:
            bore, gap, left, place = r_w - CH['wrap_t'], 0.005, len(cb['pairs']), []
            ring_r, drain_in = bore - flat - gap, True
            while left:
                n = min(left, int(2 * pi * ring_r / (wid + gap)))
                if n < left and drain_in is False:
                    FAIL.append(f'{kind} cable at {cx:.2f}: {len(cb["pairs"])} pairs do not pack into its cut end')
                    break
                if not drain_in:                           # the last ring: as small as its pairs allow
                    ring_r = max((wid + gap) * n / (2 * pi), flat + gap)
                    if ring_r + peak > last_inner - gap:
                        FAIL.append(f'{kind} cable at {cx:.2f}: the inner ring of the cut end ({ring_r + peak:.4f}) meets the outer ring ({last_inner:.4f})')
                for k in range(n):
                    phi = 2 * pi * (k + (0.5 if drain_in else 0.0)) / n
                    place.append((cx + ring_r * cos(phi), cy + ring_r * sin(phi), phi + pi / 2, 1.0 if drain_in else -1.0))
                last_inner, left, drain_in = ring_r - peak, left - n, False
            cb['cut_end_repacked'] = [n for n in (sum(1 for q in place if q[3] > 0), sum(1 for q in place if q[3] < 0))]
        for (ex, ey, th, s), p in zip(place, cb['pairs']):
            ax, bx = np.array([cos(th), sin(th)]), np.array([-sin(th), cos(th)]) * s
            put = lambda pts, c=(0.0, 0.0): [(ex + (c[0] + a) * ax[0] + (c[1] + b) * bx[0], ey + (c[0] + a) * ax[1] + (c[1] + b) * bx[1]) for a, b in pts]
            hull = pair_hull(p['diel'], p['drain_r'], p['drain_y'], CH['tape_t'], 24)(np.arange(24) / 24)[0]
            v, f = prism(put(hull), 'z', z_end + 0.004, zi)
            KIT.add(P_CABLE, E_TAPE, 'pair tape at the cut', v, f, kind, g)
            for sx in (-1, 1):
                v, f = prism(put(circle(p['diel'] - 0.001, 24), (sx * p['diel'], 0.0)), 'z', z_end + 0.0025, zi)
                KIT.add(P_CABLE, E_INSUL, 'insulation at the cut', v, f, kind, g)
                v, f = prism(put(circle(p['cond'], 24), (sx * p['diel'], 0.0)), 'z', z_end + 0.001, zi)
                KIT.add(P_CABLE, E_COPPER, 'conductor at the cut', v, f, kind, g)
            v, f = prism(put(circle(p['drain_r'] - 0.001, 24), (0.0, p['drain_y'])), 'z', z_end + 0.001, zi)
            KIT.add(P_CABLE, E_DRAIN, 'drain at the cut', v, f, kind, g)


# ---------------------------------------------------------------------------------------------------------------------
def saddle_wall(hx, half, y0, y1, cuts, z0, z1, bevel=0.006):
    """a wall across the backshell with a round seat for each cable: cuts = [(x, y, r)]"""
    top = [(hx + half, y0), (hx + half, y1)]
    for cx, cy, r in sorted(cuts, key=lambda c: -c[0]):
        if cy - r >= y1:
            continue
        dx = sqrt(r * r - (cy - y1) ** 2) if abs(cy - y1) < r else r
        a0 = math.atan2(y1 - cy, dx)
        start, end = a0, -pi - a0                              # from the right-hand edge down round the bottom to the left
        n = max(8, int(round(abs(end - start) / (2 * pi) * 64)))
        top += [(cx + r * cos(start + (end - start) * k / n), cy + r * sin(start + (end - start) * k / n)) for k in range(n + 1)]
    top += [(hx - half, y1), (hx - half, y0)]
    return prism(top, 'z', z0, z1, bevel, 2, 40.0)


def torx_screw(x, y, z, r, h, piece, head, group):
    """a pan-head screw with a six-lobe recess, standing on y"""
    rr = r * 0.46                                             # the recess's outer radius
    lobes = lambda th, zz, rad_: rad_ * (0.8 + 0.2 * np.cos(6 * th)) if abs(rad_ - rr) < 1e-9 else np.full(len(th), rad_)
    prof = [(0.0, r * 0.94), (h * 0.12, r), (h * 0.62, r), (h * 0.86, r * 0.9), (h, r * 0.72), (h, rr * 1.12), (h - 0.003, rr), (h * 0.55, rr), (0.0, rr)]
    v, f = lathe(0.0, 0.0, prof, 36, lobes)
    out = np.stack([x + v[:, 0], y + v[:, 2], z + v[:, 1]], 1)
    KIT.add(piece, SCREW, 'screw head', out, f, head, group)
    v, f = lathe(0.0, 0.0, [(h * 0.6, 0), (h * 0.6, rr), (0.001, rr), (0.001, 0)], 36, lobes)
    out = np.stack([x + v[:, 0], y + v[:, 2], z + v[:, 1]], 1)
    KIT.add(piece, RECESS, 'screw recess floor', out, f, head, group)


def build_shell(M, N):
    for kind, hx in M['heads']:
        sh = M['shell'][kind]
        cabs = [c for c in M['cables'] if c['kind'] == kind]
        zf, zr = sh['bs_z']
        inner, floor, top = sh['bs_inner'], sh['bs_floor'], sh['bs_y'][1]
        g = 'backshell fittings'
        emb = 0.005                                           # let into the walls and floor by 50 um (no light gap)
        # the rear wall the boots are captured in
        zw0, zw1 = cabs[0]['wall']
        v, f = saddle_wall(hx, inner + emb, floor - emb, top, [(c['cx'], c['cy'], c['r0'] + 0.003) for c in cabs], zw1, zw0)
        for c in cabs:
            c['seat_air'] = (0.003, 0.002)                    # the boot's neck in the rear wall, the ferrule's corners in the cradle ribs
        KIT.add(P_SHELL, INSERT, 'backshell rear wall', v, f, kind, g)
        # two cradle ribs under the ferrules
        for zc in CH['cradle_z']:
            z = zf + zc
            v, f = saddle_wall(hx, inner + emb, floor - emb, top + CH['cradle_top'], [(c['cx'], c['cy'], c['ferrule']['r'] + 0.002) for c in cabs],
                               z - CH['cradle_t'] / 2, z + CH['cradle_t'] / 2)
            KIT.add(P_SHELL, INSERT, 'ferrule cradle rib', v, f, kind, g)
        # the parting lip along each wall's top (where the old "section" strips lay)
        wall_t = (sh['bs_x'][1] - sh['bs_x'][0]) / 2 - inner
        for sx in (-1, 1):
            xm = hx + sx * (inner + wall_t * 0.5)
            v, f = box((xm - wall_t * 0.22, top - 0.004, zr + 0.03), (xm + wall_t * 0.22, top + 0.026, zf - 0.03), 0.007, 2)
            KIT.add(P_SHELL, INSERT, 'parting lip', v, f, kind, g)
        # screw bosses with threaded inserts: between twin cables, or either side of a single one
        zb = zf + CH['boss_z']
        xs = [hx] if len(cabs) == 2 else [hx - (inner - CH['boss_r'] - 0.06), hx + (inner - CH['boss_r'] - 0.06)]
        for x in xs:
            r = CH['boss_r']
            h = top - 0.03 - (floor - emb)
            prof = [(0, 0), (0, r), (h - 0.012, r), (h, r - 0.012), (h, 0.062), (h - 0.006, 0.058), (h - 0.006, 0)]
            v, f = lathe(0.0, 0.0, prof, 40)
            KIT.add(P_SHELL, INSERT, 'backshell screw boss', np.stack([x + v[:, 0], floor - emb + v[:, 2], zb + v[:, 1]], 1), f, kind, g)
            prof = [(h - 0.2, 0.058), (h - 0.004, 0.058), (h + 0.004, 0.052), (h + 0.004, 0.036), (h - 0.002, 0.03), (h - 0.16, 0.03), (h - 0.16, 0.0), (h - 0.2, 0.0)]
            v, f = lathe(0.0, 0.0, prof, 36)
            KIT.add(P_SHELL, BRASS, 'threaded insert', np.stack([x + v[:, 0], floor - emb + v[:, 2], zb + v[:, 1]], 1), f, kind, g)
        sh['bosses'] = [(round(x, 4), round(zb, 4)) for x in xs]
    # the lower case's floor screws: a six-lobe pan head over each old slotted disc
    for s in M['screws']:
        r = max(CH['screw_r'], s['r'] + 0.012)
        h = max(CH['screw_h'], (s['top'] - s['floor'] + 0.0065) / 0.6)     # the recess's floor (0.6 h) clears the old disc and its slot
        torx_screw(s['x'], s['floor'] - 0.001, s['z'], r, h, P_SHELL, s['head'], 'case screws')
    # the latch release: a spring-steel arm along each wall, out of the backshell to a ramp in the latch pocket
    for pk in M['pockets']:
        sh = M['shell'][pk['head']]
        side = pk['side']
        xw = sh['case_x'][1] if side > 0 else sh['case_x'][0]             # the wall's outer face
        ym = (pk['y'][0] + pk['y'][1]) / 2
        t, hh = CH['arm_t'], CH['arm_h']
        z_back = sh['bs_z'][0] + 0.002
        z_p0, z_p1 = pk['z']                                               # the pocket: front (toward the host), rear
        zt = z_p1 + (z_p0 - z_p1) * 0.62
        # seen from above (x outward, z along): a flat arm, then a ramp that swells to twice the thickness and falls away
        o = lambda d, z: (xw + side * d, z)
        outline = [o(0.0005, z_back), o(t, z_back), o(t, z_p1 - 0.04), o(t * 2.1, z_p1 + (zt - z_p1) * 0.7), o(t * 2.1, zt - 0.02), o(t * 0.5, zt + 0.06), o(0.0005, zt + 0.06)]
        v, f = prism(outline, 'y', ym - hh / 2, ym + hh / 2, 0.004, 2, 25.0)
        KIT.add(P_SHELL, ARM, 'latch release arm', v, f, pk['head'], 'latch release')
        # two guide lugs that hold the arm to the wall
        for zl in (z_back - (z_back - z_p1) * 0.33, z_back - (z_back - z_p1) * 0.72):
            v, f = box((min(xw, xw + side * (t + 0.012)), ym - hh / 2 - 0.035, zl - 0.05), (max(xw, xw + side * (t + 0.012)), ym - hh / 2 - 0.002, zl + 0.05), 0.005, 2)
            KIT.add(P_SHELL, ARM, 'latch arm guide', v, f, pk['head'], 'latch release')
            v, f = box((min(xw, xw + side * (t + 0.012)), ym + hh / 2 + 0.002, zl - 0.05), (max(xw, xw + side * (t + 0.012)), ym + hh / 2 + 0.035, zl + 0.05), 0.005, 2)
            KIT.add(P_SHELL, ARM, 'latch arm guide', v, f, pk['head'], 'latch release')


# ---------------------------------------------------------------------------------------------------------------------
# checks
# ---------------------------------------------------------------------------------------------------------------------
HIDE = {
    P_TWINAX: ['Twinax foil shield', 'Twinax dielectric', 'Twinax conductor copper', 'Tinned drain wire', 'Solder fillet'],
    P_CABLE: ['Molded black cable boot.001', 'Purple LSZH jacket (Credo AEC)', 'Cable end copper', 'Cable end filler', 'Cable end insulation',
              'Cable end shield foil', 'Sectioned overmold face'],
    P_SHELL: [],
}
# existing meshes a kit group is built to touch (it must: nothing floats) and may enter by its seating fit
TOUCH = {
    'twinax pairs': [], 'terminations': ['Physical 2.006'], 'ground bars': ['Physical 0.006'],
    'cable': [], 'cable cut end': [],
    'backshell fittings': ['Molded black backshell'], 'case screws': ['Satin die-cast zinc', 'Machined edge highlights.001', 'Recessed mechanical seams.001'],
    'latch release': ['Satin die-cast zinc', 'Recessed mechanical seams.001', 'Molded black backshell'],
}


def kit_tree(parts):
    vs, fs, n = [], [], 0
    for p in parts:
        vs.extend(p['verts'].tolist())
        for f in p['faces']:
            for a, b in zip(f[1:], f[2:]):
                fs.append((f[0] + n, a + n, b + n))
        n += len(p['verts'])
    return BVHTree.FromPolygons([Vector(v) for v in vs], fs, epsilon=0.0)


def check(M, ex):
    hidden = {n for names in HIDE.values() for n in names}
    out = {'groups': {}}
    trees = {}
    for name, o in ex.items():
        if name in hidden:
            continue
        trees[name] = bvh_of([o])
    for g in sorted({p['group'] for p in KIT.parts}):
        parts = [p for p in KIT.parts if p['group'] == g]
        tk = kit_tree(parts)
        crossed = {}
        for name, te in trees.items():
            n = len(tk.overlap(te))
            if n:
                crossed[name] = n
        gap = {}
        for name in TOUCH.get(g, []):
            te = trees[name]
            d = 1e9
            for p in parts:
                for v in p['verts'][::3]:
                    hit = te.find_nearest(Vector(v), 0.2)
                    if hit[0] is not None:
                        d = min(d, hit[3])
            gap[name] = round(d * 10, 4)
        stray = {n: c for n, c in crossed.items() if n not in TOUCH.get(g, [])}
        out['groups'][g] = {'parts': len(parts), 'triangles': sum(p['tris'] for p in parts), 'crosses_existing': crossed, 'nearest_mm': gap}
        if stray:
            FAIL.append(f'{g}: passes through existing geometry it is not fitted to: {stray}')
        if TOUCH.get(g) and min(gap.values()) > 0.05:
            FAIL.append(f'{g}: touches none of {TOUCH[g]} (nearest {gap} mm)')
    # pairs that pass through one another on the site's own routes (reported: the routes are not the kit's to move)
    tapes = [(p['head'], kit_tree([p])) for p in KIT.parts if p['name'] == 'pair shield tape']
    hits = {}
    for a in range(len(tapes)):
        for b in range(a + 1, len(tapes)):
            if tapes[a][0] == tapes[b][0] and tapes[a][1].overlap(tapes[b][1]):
                hits[tapes[a][0]] = hits.get(tapes[a][0], 0) + 1
    out['pairs_through_pairs'] = hits
    # the kit's own joints: what each cable part sits on
    joints = {}
    for cb in M['cables']:
        sh = M['shell'][cb['kind']]
        joints[f'{cb["kind"]} cable x {cb["cx"]:.2f}'] = {
            'flange_to_backshell_floor_mm': round((cb['cy'] - cb['boot']['flange_r'] - sh['bs_floor']) * 10, 3),
            'collar_to_backshell_wall_mm': round((sh['bs_inner'] - (abs(cb['cx'] - cb['hx']) + cb['boot']['collar_r'])) * 10, 3),
            'ferrule_to_backshell_floor_mm': round((cb['cy'] - cb['ferrule']['r'] - sh['bs_floor']) * 10, 3),
            'pairs_inside_wrap_mm': round((cb['jr'] - CH['jacket_wall'] - CH['braid_t'] - CH['wrap_t'] - cb['pack_reach']) * 10, 3),
            'boot_neck_in_rear_wall_seat_mm': round(cb['seat_air'][0] * 10, 3), 'ferrule_in_cradle_seat_mm': round(cb['seat_air'][1] * 10, 3)}
        for k, val in joints[f'{cb["kind"]} cable x {cb["cx"]:.2f}'].items():
            if val < -0.001:
                FAIL.append(f'{cb["kind"]} cable at {cb["cx"]:.2f}: {k} {val}')
    out['joints'] = joints
    total = KIT.tris()
    out['triangles'] = total
    if total > BUDGET:
        FAIL.append(f'{total} triangles, over the budget of {BUDGET}')
    return out


# ---------------------------------------------------------------------------------------------------------------------
# Blender objects, export, kit.json
# ---------------------------------------------------------------------------------------------------------------------
def make_material(name):
    base, metal, rough = MATERIALS[name][:3]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*base, 1.0)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    return m


def make_objects():
    objs = {}
    for (piece, mat), (vs, fs, n) in KIT.buf.items():
        v = np.concatenate(vs)
        bl = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1) * CM
        me = bpy.data.meshes.new(mat)
        me.from_pydata(bl.tolist(), [], fs)
        me.update()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=rad(38))
        me.materials.append(make_material(mat))
        o = bpy.data.objects.new(mat, me)
        bpy.context.scene.collection.objects.link(o)
        w = o.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
        w.weight = 60
        bpy.context.view_layer.objects.active = o
        for q in bpy.context.view_layer.objects:
            q.select_set(q is o)
        bpy.ops.object.modifier_apply(modifier=w.name)
        objs.setdefault(piece, []).append(o)
    return objs


def export(objs):
    OUT.mkdir(parents=True, exist_ok=True)
    files = {}
    for piece, os_ in objs.items():
        for q in bpy.context.view_layer.objects:
            q.select_set(q in os_)
        for o in os_:
            o.name = o.data.name = o.data.materials[0].name          # exactly the material's name in each file
        path = OUT / f'{piece}.glb'
        bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_extras=False)
        files[piece] = path
        for o in os_:
            o.name = f'{piece}:{o.data.materials[0].name}'
    return files


def glb_bounds(path):
    """bounds and triangles of a GLB from its own bytes (accessor min/max): the frame as written, +Y up, metres"""
    with open(path, 'rb') as fh:
        head = fh.read(20)
        js = json.loads(fh.read(struct.unpack_from('<I', head, 12)[0]))
    lo, hi, tris, names = [1e9] * 3, [-1e9] * 3, 0, []
    for node in js['nodes']:
        if 'mesh' not in node:
            continue
        if any(k in node for k in ('translation', 'rotation', 'scale', 'matrix')):
            FAIL.append(f'{path.name}: node {node.get("name")} carries a transform')
        mesh = js['meshes'][node['mesh']]
        names.append((node.get('name'), [js['materials'][p['material']]['name'] for p in mesh['primitives']]))
        for p in mesh['primitives']:
            a = js['accessors'][p['attributes']['POSITION']]
            lo = [min(l, m) for l, m in zip(lo, a['min'])]
            hi = [max(h, m) for h, m in zip(hi, a['max'])]
            tris += js['accessors'][p['indices']]['count'] // 3
    return lo, hi, tris, names


def r4(v):
    return [r4(x) if isinstance(x, (tuple, list, np.ndarray)) else round(float(x), 4) for x in v]


def write_kit_json(M, N, ex, files, checks):
    statics = {}
    if SIDECAR:
        for s in json.loads(SIDECAR.read_text(encoding='utf-8')).get('statics', []):
            for m in s.get('materials', []):
                statics.setdefault(m.split('.')[0], []).append(s['source'])
    pieces = {}
    what = {
        P_TWINAX: 'The 48 twinax pairs from the cable into the card (16 a plug): spiral-wrapped shield tape, two insulated conductors, the conductors stripped and '
                  'laid on their pads under solder fillets, the drain wire out of the tape to its ground pad; and a stamped ground bar on each face of each card.',
        P_CABLE: 'The three cables (one a plug): jacket, braid folded back under a hexagon-crimped ferrule, overall wrap, '
                 'a whole moulded strain-relief boot with a flange and collar either side of the backshell\'s rear wall and six flex ribs, the jacket on to a clean '
                 'cut end that shows braid, wrap, filler and every pair.',
        P_SHELL: 'What the plain shells lack: in each backshell lower half a rear wall with a round seat per cable, two cradle ribs under the ferrules, a parting '
                 'lip on the walls and screw bosses with brass inserts; a six-lobe pan head over each of the lower case\'s twelve slotted discs; a spring-steel '
                 'latch release arm with two guides on each outer wall, from the backshell to a ramp in the latch pocket.',
    }
    for piece, path in files.items():
        lo, hi, tris, names = glb_bounds(path)
        mats = {}
        for (pc, mat), _ in KIT.buf.items():
            if pc != piece:
                continue
            ps = [p for p in KIT.parts if p['piece'] == piece and p['material'] == mat]
            base, metal, rough, finish, note = MATERIALS[mat]
            mats[mat] = {'base_colour_linear': list(base), 'metallic': metal, 'roughness': rough, 'finish': finish, 'note': note,
                         'triangles': sum(p['tris'] for p in ps), 'parts': sorted({p['name'] for p in ps})}
        if tris != KIT.tris(piece):
            FAIL.append(f'{path.name}: {tris} triangles in the file, {KIT.tris(piece)} built')
        hide = []
        for name in HIDE[piece]:
            v = site_co(ex[name]) * CM
            hide.append({'mesh': name, 'material': name, 'website_static_sources': statics.get(name.split('.')[0], []),
                         'bounds_m': {'min': r4(v.min(0)), 'max': r4(v.max(0))}, 'triangles': sum(len(p.vertices) - 2 for p in ex[name].data.polygons),
                         'hide': 'whole mesh'})
        pieces[path.name] = {
            'what': what[piece], 'triangles': tris, 'bounds_m': {'min': r4(lo), 'max': r4(hi)}, 'meshes': [n for n, _ in names], 'materials': mats,
            'replaces_hide': hide,
            'groups': {g: checks['groups'][g] for g in sorted({p['group'] for p in KIT.parts if p['piece'] == piece})},
        }
    pieces[files[P_SHELL].name]['sits_over_not_hidden'] = [
        {'mesh': 'Machined edge highlights.001', 'what': 'the twelve slotted screw discs on the lower cases\' floors (the mesh also holds wall lips, stop faces, '
         'tray ribs and the lifted covers\' screws and skirt bands, which stay): each new head encloses its disc', 'at_m': [r4([s['x'] * CM, s['top'] * CM, s['z'] * CM]) for s in M['screws']]},
        {'mesh': 'Recessed mechanical seams.001', 'what': 'the screws\' slots (enclosed with the discs) and the six flat latch pockets on the walls (the release arms '
         'lie over them; the mesh also holds parting grooves, boss inserts and the pull tabs\' chevrons, which stay)',
         'at_m': [r4([(p['x'][0] + p['x'][1]) / 2 * CM, (p['y'][0] + p['y'][1]) / 2 * CM, (p['z'][0] + p['z'][1]) / 2 * CM]) for p in M['pockets']]},
        {'mesh': 'Molded black backshell', 'what': 'the plain U-channels (lower halves; the mesh also holds the lifted upper halves): the rear wall, ribs, lip and bosses '
         'stand inside the lower halves, let 0.05 mm into walls and floor'},
    ]
    pieces[files[P_CABLE].name]['note_hidden_with_it'] = ('"Sectioned overmold face" also holds the light strips along the backshell walls\' tops (the old "cut" faces); '
                                                           'copper-shell.glb puts a parting lip there, so hide it only together with copper-shell placed.')
    kit = {
        'kit': 'side-copper-parts', 'level': 'L9_copper (the same hardware on all four chipset maps)', 'written': time.strftime('%m/%d/%Y'),
        'by': 'Tools/blender_hd/copper_parts_kit_hd.py',
        'frame': 'the frame and units of SourceArt/hd/assets/side/copper-hardware.glb: metres, +Y up, x across the plugs, z along them (host at +z, cable at -z); '
                 'place every mesh with the transform of the level\'s existing copper hardware, no offset',
        'one_mesh_per_material': True, 'single_sided': True, 'triangles': checks['triangles'], 'budget': BUDGET,
        'finish_words': ['Blast', 'Brushed', 'Machined', 'Grain', 'Peel', 'none'],
        'pieces': pieces,
        'frame_proof': checks.get('frame'),
        'joints': checks['joints'],
        'measured_from_model': {
            'source': str(HW_GLB.relative_to(ROOT)).replace('\\', '/'),
            'card': {k: round(v, 4) for k, v in M['card'].items()},
            'pairs': {'count': len(M['pairs']), 'by_kind': {k: {'insulation_radius_cm': round(float(np.mean([p['diel'] for p in M['pairs'] if p['kind'] == k])), 5),
                                                               'conductor_radius_cm': round(float(np.mean([p['cond'] for p in M['pairs'] if p['kind'] == k])), 5),
                                                               'drain_radius_cm': round(float(np.mean([p['drain_r'] for p in M['pairs'] if p['kind'] == k])), 5),
                                                               'drain_offset_cm': round(float(np.mean([p['drain_y'] for p in M['pairs'] if p['kind'] == k])), 5),
                                                               'old_tape_half_width_height_offset_cm': r4(np.mean([p['tape_env'] for p in M['pairs'] if p['kind'] == k], axis=0))}
                                                           for k, _ in M['heads']},
                      'centre_lines': 'each pair\'s centre line is the old conductor tubes\' ring centres (13 stations) with the old closed tape tube\'s (15), '
                                      'joined by a centripetal Catmull-Rom curve; lateral axis = tangent x up, as the site\'s sweep',
                      'pads': 'each conductor\'s and drain\'s landing is the centre of its old solder blob'},
            'cables': [{k: (r4(v) if isinstance(v, (tuple, list)) else round(v, 4) if isinstance(v, float) else v) for k, v in c.items()
                        if k in ('kind', 'cx', 'cy', 'jr', 'r0', 'z_end', 'boot_z', 'purple', 'z_pack', 'pack_spacing')} for c in M['cables']],
            'shells': {k: {kk: (r4(vv) if isinstance(vv, (tuple, list)) else round(vv, 4)) for kk, vv in s.items()} for k, s in M['shell'].items()},
            'screws': len(M['screws']), 'latch_pockets': len(M['pockets']),
            'drain_to_conductor_clearance_mm': M.get('drain_clear_mm'),
        },
        'from_build_script': {'source': str(SITE_PY.relative_to(ROOT)).replace('\\', '/'),
                              'numbers': {k: N[k] for k in ('HEADS', 'TWINAX', 'OSFP_W', 'BACKSHELL', 'BACKSHELL_W', 'BACKSHELL_R', 'CARD_TOP', 'LIFT')}},
        'chosen_cm': CH,
        'cable_details': [{'kind': c['kind'], 'cx_cm': round(c['cx'], 4), 'wrap_mouth_z_cm': c['wrap_mouth_z'], 'ferrule': c['ferrule'], 'boot': c['boot'],
                           'pairs': len(c['pairs']), 'cut_end': ('packed again in rings of %s (outer, inner), pairs lying round the centre: the measured places overlap' % c['cut_end_repacked'])
                           if 'cut_end_repacked' in c else 'as the site packs it (measured)'} for c in M['cables']],
        'ground_bars': M.get('bars'),
        'pairs_through_pairs': checks.get('pairs_through_pairs'),
        'placement_notes': [
            'Hide the meshes under replaces_hide before placing a piece; each is a whole mesh of copper-hardware.glb with one role in the website export, so nothing else goes with it.',
            "The light paths ride the pairs' centre lines, which are kept, to z = -6.4 cm. From the overall wrap's mouth (cable_details wrap_mouth_z_cm: %s) they now run "
            'inside the wrap, jacket and boot (whole, no longer a sectioned half shell): trim them there or show them through the cable as the closed hardware of other levels does.'
            % ', '.join(sorted({'%.2f' % c['wrap_mouth_z'] for c in M['cables']})),
            'The covers, the backshells\' upper halves and the pull tabs stay lifted; the kit adds nothing to them.',
            'Small turned parts and thin plates seen from centimetres away: Nanite off, as the rack feed kit.',
        ],
        'notes': NOTES, 'failures': FAIL,
    }
    (OUT / 'kit.json').write_text(json.dumps(kit, indent=1, default=lambda o: o.tolist() if hasattr(o, 'tolist') else str(o)), encoding='utf-8')
    return kit


# ---------------------------------------------------------------------------------------------------------------------
# previews
# ---------------------------------------------------------------------------------------------------------------------
VIEWS = {   # name: (camera, target, vertical field of view) in site cm; the first four are the app's own views (sidecar)
    'overview': ((0, 12.5, 14), (0, 0.9, 0), 35), 'dac': ((-3.3, 2.67, 2.8), (-4.6, 1.12, -0.2), 35),
    'acc': ((0.745, 2.625, 2.8), (-0.555, 1.075, -0.2), 35), 'aec': ((5.9, 2.734, 2.8), (4.6, 1.184, -0.2), 35),
    'dac_fan': ((-3.0, 3.2, -0.6), (-4.6, 0.9, -3.4), 30), 'dac_boot': ((-2.2, 2.6, -3.2), (-4.6, 0.9, -5.4), 30),
    'dac_end': ((-3.2, 2.2, -9.5), (-4.6, 0.9, -6.6), 25), 'aec_boot': ((7.0, 2.6, -3.2), (4.6, 0.9, -5.4), 30),
    'solder': ((-3.9, 1.5, -0.6), (-4.6, 0.95, -1.5), 22), 'solder_close': ((-4.25, 1.22, -1.05), (-4.5, 0.96, -1.5), 22),
    'acc_crimp': ((1.6, 2.4, -2.6), (0.2, 0.85, -4.0), 26), 'aec_crimp': ((6.3, 2.3, -2.5), (4.6, 0.85, -3.9), 24),
    'acc_side': ((3.2, 1.6, -1.0), (0, 0.6, -1.4), 30), 'acc_under': ((-2.4, 0.2, -3.4), (0, 0.8, -1.9), 26),
    'acc_latch': ((3.4, 1.3, -1.2), (1.13, 0.3, -1.0), 22), 'aec_end': ((6.2, 1.8, -8.6), (4.6, 0.9, -6.7), 22),
    'acc_rear': ((0.9, 3.3, -8.6), (0, 0.9, -4.6), 26),
}
BEFORE_VIEWS = ('overview', 'dac', 'acc', 'aec', 'dac_fan', 'dac_boot', 'dac_end', 'aec_boot', 'solder', 'acc_crimp', 'acc_side', 'acc_latch', 'acc_rear')


def bl(p):
    return Vector((p[0] * CM, -p[2] * CM, p[1] * CM))


def render_previews(ex, kit_objs):
    S = bpy.context.scene
    S.render.engine = 'CYCLES'
    S.cycles.samples = SAMPLES
    S.cycles.use_denoising = True
    if DEVICE == 'gpu':
        try:
            pr = bpy.context.preferences.addons['cycles'].preferences
            pr.compute_device_type = 'OPTIX'
            pr.get_devices()
            for d in pr.devices:
                d.use = d.type != 'CPU'
            S.cycles.device = 'GPU'
        except Exception as e:                                 # no GPU here: the CPU renders the same picture
            NOTES.append(f'preview on CPU: {e}')
    S.render.resolution_x, S.render.resolution_y = RES
    S.render.image_settings.file_format = 'PNG'
    S.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('studio')
    S.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.055, 0.06, 1)

    def light(name, at, size, power, target=(0, 0.9, -2)):
        l = bpy.data.lights.new(name, 'AREA')
        l.size, l.energy = size * CM, power
        o = bpy.data.objects.new(name, l)
        S.collection.objects.link(o)
        o.location = bl(at)
        o.rotation_euler = (bl(target) - o.location).to_track_quat('-Z', 'Y').to_euler()
    light('key', (-12, 22, 10), 18, 1.2)
    light('fill', (14, 12, 8), 22, 0.5)
    light('rim', (2, 14, -22), 16, 0.9)
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, -0.0002))
    floor = bpy.context.object
    fm = bpy.data.materials.new('preview floor')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.02, 0.02, 0.022, 1)
    fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
    floor.data.materials.append(fm)
    # the lifted covers, upper backshells and pull tabs are see-through in the app: left out here (faces above 19 mm)
    for o in ex.values():
        bm = bmesh.new()
        bm.from_mesh(o.data)
        gone = [f for f in bm.faces if min((o.matrix_world @ v.co).z for v in f.verts) > 0.019]
        bmesh.ops.delete(bm, geom=gone, context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    cam = bpy.data.cameras.new('preview')
    co = bpy.data.objects.new('preview', cam)
    S.collection.objects.link(co)
    S.camera = co
    cam.clip_start, cam.clip_end, cam.sensor_fit = 0.0005, 10, 'VERTICAL'
    hidden = {n for names in HIDE.values() for n in names}
    want = [v for v in OPTS.get('views', ','.join(VIEWS)).split(',') if v]
    PREVIEW.mkdir(parents=True, exist_ok=True)
    for tag in (('before', 'after') if BEFORE else ('after',)):
        for o in kit_objs:
            o.hide_render = tag == 'before'
        for n, o in ex.items():
            o.hide_render = tag == 'after' and n in hidden
        for name in want:
            if name not in VIEWS or (tag == 'before' and name not in BEFORE_VIEWS):
                continue
            at, target, fov = VIEWS[name]
            co.location = bl(at)
            co.rotation_euler = (bl(target) - co.location).to_track_quat('-Z', 'Y').to_euler()
            cam.angle_y = rad(fov)
            S.render.filepath = str(PREVIEW / f'{name}_{tag}.png')
            bpy.ops.render.render(write_still=True)
            print('COPPER_KIT_PREVIEW', S.render.filepath, flush=True)


# ---------------------------------------------------------------------------------------------------------------------
# run
# ---------------------------------------------------------------------------------------------------------------------
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    N = site_numbers(SITE_PY)
    ex = {o.name: o for o in import_glb(HW_GLB) if o.type == 'MESH'}
    M = measure(N, ex)
    print('COPPER_KIT measured: pairs', len(M['pairs']), 'cables', len(M['cables']), 'screws', len(M['screws']), 'pockets', len(M['pockets']), flush=True)
    if FAIL:
        return None
    build_twinax(M, N)
    build_cable(M, N)
    build_shell(M, N)
    print('COPPER_KIT built', {p: KIT.tris(p) for p in (P_TWINAX, P_CABLE, P_SHELL)}, round(time.time() - T0, 1), 's', flush=True)
    checks = check(M, ex)
    objs = make_objects()
    files = export(objs)
    # the frame, proved on the files as written: read each GLB back beside the existing hardware and compare with what was built
    frame, shown = {}, []
    for piece, path in files.items():
        back = [o for o in import_glb(path) if o.type == 'MESH']
        v = np.concatenate([site_co(o) for o in back])
        built = np.concatenate([p['verts'] for p in KIT.parts if p['piece'] == piece])
        err = max(np.abs(v.min(0) - built.min(0)).max(), np.abs(v.max(0) - built.max(0)).max())
        names = glb_bounds(path)[3]                               # node and material names as the file holds them
        frame[path.name] = {'read_back_bounds_error_mm': round(float(err) * 10, 5), 'meshes': sorted(n for n, _ in names),
                            'names_equal_materials': all(mats == [n] for n, mats in names), 'meshes_read_back': len(back)}
        if not frame[path.name]['names_equal_materials'] or len(back) != len(names):
            FAIL.append(f'{path.name}: a mesh is not named as its one material ({names})')
        if err > 1e-4:
            FAIL.append(f'{path.name}: read back {err * 10:.4f} mm from what was built')
        shown.extend(back)
    for os_ in objs.values():                                   # the previews show the files as written, read back
        for o in os_:
            me = o.data
            bpy.data.objects.remove(o)
            bpy.data.meshes.remove(me)
    checks['frame'] = frame
    kit = write_kit_json(M, N, ex, files, checks)
    print('COPPER_KIT groups', json.dumps(checks['groups']), flush=True)
    print('COPPER_KIT joints', json.dumps(checks['joints']), 'pairs through pairs', checks['pairs_through_pairs'], flush=True)
    print('COPPER_KIT frame', json.dumps(frame), flush=True)
    if PREVIEW and not FAIL:
        render_previews(ex, shown)
    return kit


main()
for f in FAIL:
    print('COPPER_KIT_FAIL', f)
print('COPPER_KIT_FAIL' if FAIL else 'COPPER_KIT_DONE', KIT.tris(), 'triangles', round(time.time() - T0, 1), 's', flush=True)
if FAIL:
    raise SystemExit(1)
