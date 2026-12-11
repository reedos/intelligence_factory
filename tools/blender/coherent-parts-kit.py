"""Real parts for the coherent pluggable module's stand-ins (level 8; written 12/09/2026).

What: a kit of ADDED high-detail pieces for the 800ZR coherent module, in exactly the coordinates and units of
SourceArt/hd/assets/side/coherent-hardware.glb (metres, +Y up, x along the module toward the fiber end, z across), so
Unreal places every kit mesh with the transform of the level's existing hardware and no offset. One GLB per take-apart
group the pieces ride with (Tools/blender_hd/explode_groups.py, COHERENT_MOVES):
  coherent-parts-board.glb   rides with the board (group "board"): the duplex LC receptacle on its carrier, the laser
                             package's case, lugs, fiber snout, boot and folded flex tail with its board connector,
                             the splitter that feeds modulator and receiver, the four fiber blocks at the photonic
                             dies, and eight clips that carry the two line fibers along the board
  coherent-parts-cover.glb   rides with the top housing (group "cover"): a bezel that closes the housing's hollow nose
                             round the receptacle, the two hangers that carry the pull tab's latch brackets, and the
                             pull tab itself with true rounds
Nothing rides with the lower case (group "base", which does not move), so there is no third file.
In each GLB there is ONE mesh object per material, named exactly as its material. Single-sided materials.
kit.json beside them lists, for every piece: what it is, its group, what existing geometry it replaces (whole meshes
Unreal should hide, by their names in coherent-hardware.glb and in the grouped copy explode-coherent-side.glb, with
bounds) or covers (stand-ins that share a mesh with parts that stay: those are not hidden, the piece is built round
them and a ray test proves no point of them can be seen), its bounds, triangles, the materials with a suggested look,
and which numbers were measured and which chosen.

Why: the 12/06/2026 audit (Docs/AUDIT-1206.md, "L8 coherent module") judged the level as 4K film frames and found
"the LC receptacle as a plain box with beams ending in air; the laser can and fibre holder as stand-ins" and a lid
with a "hollow nose". Read in the build script (Tools/blender_hd/site/build-links.py, coherent() and
duplex_lc_receptacle()) and in the stills (Renders/checks/audit_1205/L8_coherent/review), the stand-ins are:
  - the LC receptacle: a box with two square holes, on a flat plate that sticks out under it; two 0.9 mm cylinders
    for strain reliefs at the back, where the line fibers end on the box's face;
  - the laser (nano-ITLA): a plain box with nothing holding it to the board; a cylinder for its fiber snout and
    another for the boot; its flex tail two flat plates meeting at a square corner, on a plain block;
  - the "fused tap" where the laser's fiber splits: a glass box on a ceramic block;
  - the four fiber attach blocks at the photonic dies: plain glass boxes;
  - the two line fibers: 30 mm along the board, 0.9 mm above it, carried by nothing;
  - the top housing's nose: an open hood of sheet thickness; the pull tab's latch brackets hang 1.35 mm under it
    with nothing between; the pull tab's rounds are a few flat facets each, and it fills the corner of the
    receptacle's part view.
Found and NOT replaced (see kit.json "not_replaced"): the pull tab's two latch brackets (plain dark blocks; the tab's
arms end in them), the lower case's front pillars and sill (plain blocks, but they are part of the case's own mesh),
the laser's lid, label and bars (kept: they carry the level's fine Nanite grid), the board's passives and packages,
and the light paths ("beams ending in air": the flows are not hardware).

What is modeled, and from what:
  LC receptacle   A pigtailed duplex LC receptacle as transceivers carry: a molded housing with two ports (4.6 mm
                  square plug openings with a stepped mouth, a latch keyway under the roof and a latch window through
                  it), a locating flange, and in each port a turned steel sleeve holder with a zirconia split sleeve
                  (the slit shows) round a 1.25 mm ferrule stub; behind the housing each holder ends in a flange, a
                  neck and a short boot with a bell mouth that the line fiber enters. It sits in a stamped steel
                  carrier (a tray round the old plate, two cheeks with windows, a deck with two socket screws where
                  the old screws were). Proportions follow the LC interface (IEC 61754-20: 1.25 mm ferrules, a 4.5 mm
                  plug body); the port pitch is the level's 6.0 mm (the standard duplex pitch is 6.25 mm), measured
                  from the existing sleeves, and the cavity is as deep as the old body allows (4.2 mm; a real port
                  is deeper). Representative: no public drawing of this module's receptacle exists.
  Laser package   The case as a brazed stack (base, frame, seal ring) inside the old box's envelope (the site's
                  25 x 15.6 x 6.5 mm, the OIF nano-ITLA size), under the existing lid; four lugs with socket screws
                  at its ends (the sides are 1 mm from the line fibers); the snout as a weld flange, a tube and a
                  nipple under a grooved boot; on the other end a ceramic feedthrough with gold pads and a flex tail
                  soldered to it, folded back in a C onto a board-to-board plug and receptacle (stiffener, contact
                  tails, hold-downs). Representative: package makers publish the envelope, not the mechanics.
  Splitter        A small steel splitter housing with a welded lid on a ceramic pedestal with an adhesive fillet, an
                  input nipple facing the laser's boot and an epoxy bead where the two fibers leave. Representative.
  Fiber blocks    At each photonic die's fiber port a glass V-groove block and lid with an epoxy bead on the fiber
                  and squeezed-out beads at the die facet; the old blocks hung half off the die's carrier, so a
                  ceramic riser on the board carries the overhang. Representative.
  Fiber clips     Four molded snap-in saddles under each line fiber's straight run. Representative.
  Nose bezel      A plate across the hood's open front with an opening that comes down over the receptacle when the
                  module is closed (the closed view moves the board -11.9 mm and the housing -31.7 mm, read from
                  Tools/if_build/ue_if_close.py), with a raised rim round the opening. Its foot is notched over the
                  case walls.
  Latch hangers   An angle from each latch bracket's top up to the hood's ceiling.
  Pull tab        The site's own tab (Tools/blender_hd/site/osfp_parts.py keeps its rectangular style on purpose):
                  the same outline, section and place, measured from the old mesh, with round corners and edges
                  and five molded grip ribs on each face of the bar. No text.
No vendor names, logos or text anywhere.

Where the numbers come from: every position and size of what a piece attaches to is MEASURED at run time from
coherent-hardware.glb (the old receptacle body, its sleeves, plate and screws; the laser's case, snout, flex and board
connector; the tap's glass and mount; the attach blocks and the dies' carriers; the fibers' ends, radius and runs; the board;
the hood's inside, the brackets, the pull tab, the case's walls, pillars and bosses) and printed as COHERENT_PARTS_MEASURE; kit.json holds
them under "measured". The closed view's moves are read from ue_if_close.py and the take-apart's from
SourceArt/hd/explode-coherent-side.json. CHOSEN are the parts' own proportions (wall thicknesses, radii, screw
sizes, the flex's fold), listed per piece in kit.json under "chosen".

Checks (check=1, the default; a failure prints COHERENT_PARTS_FAIL and ends with exit code 1, and the GLBs and
kit.json already in out_dir are left as they were):
  - every solid is closed (each edge has two faces) with outward faces (positive volume);
  - round parts have 24 sides or more, 32 on anything turned and 64 on the sleeves, holders, snout and boots (the
    helpers' own counts; kit.json "round_sides_min" per piece);
  - covered stand-ins: no sample point of the old plate, its screws and slots, the old board connector or the tap's
    mount can be seen from outside (26 rays from every vertex);
  - nothing floats: kit solids that touch or cross form clusters, and every cluster touches existing hardware of
    its own take-apart group (0.03 mm);
  - nothing passes through existing hardware that stays, except where a piece is built round a part by design
    (ALLOWED below; kit.json "enters" lists every pair found). The same test in the closed pose is reported in
    kit.json "closed_pose" (the level's own parts already cross each other there, inside the shut shell), and no
    kit piece of the board may cross a kit piece of the top housing in the closed pose;
  - the fibers run inside the bores built for them (each fiber vertex inside a boot is nearer the axis than the bore);
  - the triangle budget (400,000).

Usage:
blender -b --factory-startup --python-exit-code 1 -P Tools/blender_hd/coherent_parts_kit_hd.py -- [out_dir]
        [preview_dir] [check=1] [views=<names>|all|none] [samples=64] [device=gpu|cpu] [pairs=1]
out_dir defaults to SourceArt/hd/assets/side-coherent-parts. With preview_dir the written GLBs are imported again
beside coherent-hardware.glb (the proof that the frame is the same: kit.json "frame_proof" holds each kit mesh's
distance to the hardware it seats on, measured on the re-imported files) and rendered with Cycles, 1920x1080:
<view>_before.png (the hardware as it is) and <view>_after.png (stand-ins hidden, kit in), and two stills of the
closed pose from the grouped copy. pairs=0 renders the "after" stills only. Scratch files go under preview_dir.
Prints COHERENT_PARTS_DONE."""
import sys, math, json, re, pathlib
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
pos = [a for a in args if '=' not in a]
OPTS = dict(a.split('=', 1) for a in args if '=' in a)
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(pos[0]).resolve() if pos else ROOT / 'SourceArt/hd/assets/side-coherent-parts'
PREVIEW = pathlib.Path(pos[1]).resolve() if len(pos) > 1 else None
CHECK = OPTS.get('check', '1') == '1'
SAMPLES = int(OPTS.get('samples', '64'))
DEVICE = OPTS.get('device', 'gpu')
PAIRS = OPTS.get('pairs', '1') == '1'
VIEWS = OPTS.get('views', 'all')
HW_GLB = ROOT / 'SourceArt/hd/assets/side/coherent-hardware.glb'
EX_GLB = ROOT / 'SourceArt/hd/explode-coherent-side.glb'
EX_JSON = ROOT / 'SourceArt/hd/explode-coherent-side.json'
CLOSE_PY = ROOT / 'Tools/if_build/ue_if_close.py'
SIDECAR = ROOT / 'Bundle/levels/8-coherent-rubin/sidecar.json'
FILES = {'board': 'coherent-parts-board.glb', 'cover': 'coherent-parts-cover.glb'}
BUDGET = 400000
TOUCH = 0.03                 # mm: touching
rad, sin, cos, pi, hypot = math.radians, math.sin, math.cos, math.pi, math.hypot
FAIL, NOTES = [], []

# material -> (linear base colour, metallic, roughness, finish word for M_IF_HDSurface)
LOOKS = {
    'LC receptacle housing': ((0.060, 0.064, 0.072), 0.0, 0.46, 'Grain'),
    'LC sleeve zirconia': ((0.86, 0.85, 0.80), 0.0, 0.30, 'none'),
    'Turned stainless steel': ((0.62, 0.63, 0.64), 1.0, 0.30, 'Machined'),
    'LC carrier steel': ((0.50, 0.52, 0.54), 1.0, 0.42, 'Brushed'),
    'Coherent screw steel': ((0.58, 0.59, 0.60), 1.0, 0.34, 'Machined'),
    'Fiber boot black': ((0.020, 0.021, 0.023), 0.0, 0.62, 'Grain'),
    'ITLA case kovar': ((0.42, 0.43, 0.45), 1.0, 0.38, 'Blast'),
    'ITLA snout kovar': ((0.55, 0.52, 0.46), 1.0, 0.30, 'Machined'),
    'Alumina ceramic': ((0.80, 0.78, 0.72), 0.0, 0.55, 'Grain'),
    'Gold metallization': ((1.0, 0.72, 0.30), 1.0, 0.30, 'none'),
    'Flex polyimide': ((0.62, 0.34, 0.06), 0.0, 0.40, 'none'),
    'Flex copper trace': ((0.50, 0.24, 0.07), 0.6, 0.38, 'none'),
    'Connector LCP black': ((0.030, 0.030, 0.034), 0.0, 0.45, 'Grain'),
    'Fiber block glass': ((0.58, 0.66, 0.70), 0.0, 0.12, 'none'),
    'Fiber epoxy': ((0.72, 0.64, 0.40), 0.0, 0.25, 'none'),
    'Fiber clip polymer': ((0.74, 0.72, 0.66), 0.0, 0.50, 'Grain'),
    'Nose bezel nickel': ((0.38, 0.46, 0.52), 0.82, 0.32, 'Blast'),
    'Nose latch hanger': ((0.035, 0.038, 0.045), 0.6, 0.45, 'Blast'),
    'Pull tab white HD': ((0.80, 0.81, 0.80), 0.0, 0.55, 'Grain'),
}
LOOK_NOTES = {
    'Nose bezel nickel': "dress it in the level's own instance for 'Satin nickel lifted cover': it is the same casting",
    'Nose latch hanger': "dress it as '03 | Dark anodized metal' (the latch brackets it carries)",
    'ITLA case kovar': "the old 'Nano ITLA nickel case' look fits: the lid above it stays",
    'Pull tab white HD': "dress it in the level's own instance for 'Pull tab white (coherent, no MSA row)'",
}
# whole meshes of coherent-hardware.glb that are stand-ins only, and the piece that takes their place
HIDE = {
    'Molded LC receptacle body': 'lc_receptacle',
    'Zirconia ferrule sleeve': 'lc_receptacle',
    'Molded black cable boot': 'lc_receptacle and itla_snout',
    'Kovar fiber feedthrough': 'itla_snout',
    'Polyimide flex tail': 'itla_flex',
    'Nano ITLA nickel case': 'itla_case',
    'Fiber attach glass': 'fiber_blocks',
    'Physical 9': 'cw_splitter',
    'Pull tab white (coherent, no MSA row)': 'pull_tab',
}
# a piece may enter these existing meshes (it is built round them or seats in them), and why
ALLOWED = {
    ('lc_receptacle', 'Physical 14'): 'the line fiber runs into the boot and holder',
    ('lc_receptacle', 'Physical 15'): 'the line fiber runs into the boot and holder',
    ('lc_carrier', 'Machined edge highlights'): 'built round the old plate and its two screws',
    ('lc_carrier', 'Recessed mechanical seams'): 'the old screws\' slots lie inside the deck',
    ('lc_carrier', 'Physical 6'): 'the tray\'s rim seats 0.02 mm into the board\'s underside',
    ('lc_carrier', 'Physical 10'): 'the tray\'s rim seats 0.02 mm into the board\'s underside',
    ('lc_receptacle', 'Machined edge highlights'): 'the housing stands on the old plate',
    ('itla_case', 'Recessed mechanical seams'): 'the dark gasket line between case and lid lies in the seal ring\'s top',
    ('itla_case', 'Nano ITLA seam-welded lid'): 'the lid stands on the seal ring',
    ('itla_case', 'Physical 6'): 'lugs and case stand on the board',
    ('itla_case', 'Physical 13'): 'the laser\'s fiber ends in the case wall, inside the snout',
    ('itla_snout', 'Physical 13'): 'the laser\'s fiber runs through snout and boot',
    ('itla_flex', 'Molded active package'): 'the receptacle is built round the old connector block',
    ('itla_flex', 'Physical 6'): 'the receptacle and its tails stand on the board',
    ('cw_splitter', 'Package ceramic'): 'built round the old mount',
    ('cw_splitter', 'Physical 13'): 'the fibers run through the splitter',
    ('cw_splitter', 'Physical 6'): 'the pedestal\'s adhesive stands on the board',
    ('fiber_blocks', 'Physical 13'): 'the fibers lie in the blocks',
    ('fiber_blocks', 'Physical 14'): 'the fibers lie in the blocks',
    ('fiber_blocks', 'Physical 15'): 'the fibers lie in the blocks',
    ('fiber_blocks', 'Cleaved die edge'): 'the facet fillet wets the die edge',
    ('fiber_blocks', 'Package ceramic'): 'the blocks stand on the dies\' carriers',
    ('fiber_blocks', 'Physical 1'): 'the facet fillet wets the die',
    ('fiber_blocks', 'Physical 2'): 'the facet fillet wets the die',
    ('fiber_blocks', 'Physical 6'): 'the risers stand on the board',
    ('fiber_clips', 'Physical 14'): 'the fiber lies in the clip',
    ('fiber_clips', 'Physical 15'): 'the fiber lies in the clip',
    ('fiber_clips', 'Physical 6'): 'the clips stand on the board',
    ('nose_bezel', 'Satin nickel lifted cover'): 'the bezel seats 0.08 mm into the hood\'s walls and roof',
    ('nose_bezel', 'Recessed mechanical seams'): 'the hood\'s dark liner lies 0.01 mm inside its walls',
    ('latch_hangers', '03 | Dark anodized metal'): 'the hanger\'s foot seats on the latch bracket',
    ('latch_hangers', 'Satin nickel lifted cover'): 'the hanger\'s post seats in the hood\'s roof',
    ('latch_hangers', 'Recessed mechanical seams'): 'the hood\'s dark liner lies 0.01 mm inside its roof',
    ('pull_tab', '03 | Dark anodized metal'): 'the arms end inside the latch brackets, as the old tab\'s did',
}


def fail(msg):
    FAIL.append(msg)
    print('COHERENT_PARTS_FAIL', msg, flush=True)


def r3(v):
    return [round(float(x), 3) for x in v]


# ------------------------------------------------------------------ reading the existing hardware
def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.data.objects if o not in before]


def site_mm(o):
    """vertices and triangles of an imported object in the GLB's own frame, in mm (x, y up, z)"""
    me = o.data
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    M = np.array(o.matrix_world)
    w = co @ M[:3, :3].T + M[:3, 3]
    V = np.stack([w[:, 0], w[:, 2], -w[:, 1]], 1) * 1000.0
    me.calc_loop_triangles()
    T = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
    me.loop_triangles.foreach_get('vertices', T)
    return V, T.reshape(-1, 3)


def islands(V, T):
    """connected pieces (after welding coincident vertices): list of vertex index arrays into V"""
    key = np.round(V / 1e-4).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    parent = np.arange(inv.max() + 1)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    for t in T:
        a, b, c = find(inv[t[0]]), find(inv[t[1]]), find(inv[t[2]])
        parent[b] = a
        parent[c] = a
    roots = np.array([find(a) for a in range(len(parent))])[inv]
    return [np.nonzero(roots == r)[0] for r in np.unique(roots)]


def bounds(P):
    return {'lo': r3(P.min(0)), 'hi': r3(P.max(0))}


def bvh_of(V, T, shift=(0, 0, 0)):
    s = np.array(shift)
    return BVHTree.FromPolygons([tuple(p) for p in (V + s)], [tuple(int(i) for i in t) for t in T], epsilon=0.0)


bpy.ops.wm.read_factory_settings(use_empty=True)
HW = {}                                  # mesh name in coherent-hardware.glb -> (V mm, T)
for o in import_glb(HW_GLB):
    if o.type == 'MESH':
        HW[o.name] = site_mm(o)
HWX = {}                                 # (group, material) from the grouped copy -> (V mm, T)
for o in import_glb(EX_GLB):
    if o.type == 'MESH' and o.name.startswith('EXPLODE '):
        g, m = o.name[len('EXPLODE '):].split(' | ', 1)
        HWX[(g, m)] = site_mm(o)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for name in HIDE:
    if name not in HW:
        fail(f'{name} is not a mesh of {HW_GLB.name}: the hardware changed, read build-links.py again')
if FAIL:
    raise SystemExit(1)
CLOSE = {'board': 0.0, 'cover': 0.0, 'pad': 0.0, 'base': 0.0}
mt = re.search(r"COHERENT_MM\s*=\s*\{([^}]*)\}", CLOSE_PY.read_text(encoding='utf-8'))
for k, v in re.findall(r"'Explode_(\w+)'\s*:\s*(-?[\d.]+)", mt.group(1)):
    CLOSE[k] = float(v)
APART = {k: v[1] * 1000.0 for k, v in json.loads(EX_JSON.read_text(encoding='utf-8'))['moves_m'].items()}


def isl(name, where=None):
    """islands of one hardware mesh as point arrays, optionally those whose bounds satisfy where(lo, hi)"""
    V, T = HW[name]
    out = [V[i] for i in islands(V, T)]
    return [P for P in out if where is None or where(P.min(0), P.max(0))]


def one(name, where, what):
    got = isl(name, where)
    if len(got) != 1:
        fail(f'{what}: expected one piece of {name}, found {len(got)}')
        raise SystemExit(1)
    return got[0]


M = {}
P = HW['Molded LC receptacle body'][0]
LCB = {'x0': P[:, 0].min(), 'x1': P[:, 0].max(), 'y0': P[:, 1].min(), 'y1': P[:, 1].max(), 'hw': P[:, 2].max()}
sl = sorted(isl('Zirconia ferrule sleeve'), key=lambda Q: Q[:, 2].mean())
PORT_Z = [float((Q[:, 2].min() + Q[:, 2].max()) / 2) for Q in sl]
AXIS_Y = float(np.mean([(Q[:, 1].min() + Q[:, 1].max()) / 2 for Q in sl]))
near_lc = lambda lo, hi: hi[0] > LCB['x0'] - 6 and lo[1] > LCB['y0'] - 0.6 and hi[1] < LCB['y0'] + 0.3 and abs(lo[2]) < 7
old_plate = one('Machined edge highlights', lambda lo, hi: near_lc(lo, hi) and hi[0] - lo[0] > 5, 'the old LC plate')
old_screws = isl('Machined edge highlights', lambda lo, hi: near_lc(lo, hi) and hi[0] - lo[0] < 2)
old_slots = isl('Recessed mechanical seams', lambda lo, hi: near_lc(lo, hi) and hi[0] - lo[0] < 2)
PLATE = {'x0': old_plate[:, 0].min(), 'x1': old_plate[:, 0].max(), 'y0': old_plate[:, 1].min(), 'y1': old_plate[:, 1].max(), 'hw': old_plate[:, 2].max()}
SCREWS = [(float((Q[:, 0].min() + Q[:, 0].max()) / 2), float((Q[:, 2].min() + Q[:, 2].max()) / 2)) for Q in old_screws]
SCREW_TOP = max([Q[:, 1].max() for Q in old_screws + old_slots])
SCREW_R = max((Q[:, 0].max() - Q[:, 0].min()) / 2 for Q in old_screws)
BOARD = HW['Physical 6'][0]
BOARD_TOP, BOARD_BOT, BOARD_END, BOARD_HW = BOARD[:, 1].max(), BOARD[:, 1].min(), BOARD[:, 0].max(), BOARD[:, 2].max()
P = HW['Nano ITLA nickel case'][0]
ITLA = {'x0': P[:, 0].min(), 'x1': P[:, 0].max(), 'y0': P[:, 1].min(), 'y1': P[:, 1].max(), 'hw': P[:, 2].max()}
FIB = {}
for s, name in ((-1, 'Physical 14'), (1, 'Physical 15')):
    V = HW[name][0]
    end = V[V[:, 0] > V[:, 0].max() - 0.02]
    c = end.mean(0)
    run = V[(V[:, 0] > ITLA['x0'] - 5.5) & (V[:, 0] < ITLA['x1'] + .5)]      # the straight run beside the laser package: its two end rings
    FIB[s] = {'name': name, 'end': c, 'r': float(np.linalg.norm(end[:, 1:] - c[1:], axis=1).mean()),
              'run_y': float((run[:, 1].min() + run[:, 1].max()) / 2), 'run_z': float((run[:, 2].min() + run[:, 2].max()) / 2)}
LID_BOT = HW['Nano ITLA seam-welded lid'][0][:, 1].min()
P = HW['Kovar fiber feedthrough'][0]
SNOUT = {'x0': P[:, 0].min(), 'x1': P[:, 0].max(), 'y': (P[:, 1].min() + P[:, 1].max()) / 2, 'z': (P[:, 2].min() + P[:, 2].max()) / 2,
         'r': (P[:, 1].max() - P[:, 1].min()) / 2}
P = HW['Polyimide flex tail'][0]
FLEX_HW = P[:, 2].max()
P = one('Molded active package', lambda lo, hi: lo[0] > ITLA['x1'], 'the old board connector')
B2B = {'x0': P[:, 0].min(), 'x1': P[:, 0].max(), 'y0': P[:, 1].min(), 'y1': P[:, 1].max(), 'hw': P[:, 2].max()}
old_b2b = P
P = HW['Physical 9'][0]
TAP = {'x0': P[:, 0].min(), 'x1': P[:, 0].max(), 'y0': P[:, 1].min(), 'y1': P[:, 1].max(), 'hw': P[:, 2].max()}
old_mount = one('Package ceramic', lambda lo, hi: lo[0] > TAP['x0'] - 0.5 and hi[0] < TAP['x1'] + 0.5 and abs(hi[1] - TAP['y0']) < 0.05, 'the old tap mount')
MOUNT = {'x0': old_mount[:, 0].min(), 'x1': old_mount[:, 0].max(), 'y0': old_mount[:, 1].min(), 'y1': old_mount[:, 1].max(), 'hw': old_mount[:, 2].max()}
CW = HW['Physical 13'][0]
ATTACH = []
ALLFIB = np.concatenate([HW[n][0] for n in ('Physical 13', 'Physical 14', 'Physical 15')])
for Q in sorted(isl('Fiber attach glass'), key=lambda Q: Q[:, 2].mean()):
    a = {'x0': Q[:, 0].min(), 'x1': Q[:, 0].max(), 'y0': Q[:, 1].min(), 'y1': Q[:, 1].max(), 'zc': (Q[:, 2].min() + Q[:, 2].max()) / 2,
         'hw': (Q[:, 2].max() - Q[:, 2].min()) / 2}
    f = ALLFIB[(ALLFIB[:, 0] > a['x0']) & (ALLFIB[:, 0] < a['x1'] + 0.25) & (np.abs(ALLFIB[:, 2] - a['zc']) < 0.6)]
    g = ALLFIB[(ALLFIB[:, 0] > a['x1'] + 0.25) & (ALLFIB[:, 0] < a['x1'] + 0.75) & (np.abs(ALLFIB[:, 2] - a['zc']) < 0.8)]
    a['fy'] = float((f[:, 1].min() + f[:, 1].max()) / 2)
    a['fz'] = float((f[:, 2].min() + f[:, 2].max()) / 2)
    a['fz_rear'] = float((g[:, 2].min() + g[:, 2].max()) / 2)
    a['fy_rear'] = float((g[:, 1].min() + g[:, 1].max()) / 2)
    ATTACH.append(a)
hood = one('Recessed mechanical seams', lambda lo, hi: lo[1] > 30, "the hood's dark liner")
HOOD = {'x0': hood[:, 0].min(), 'x1': hood[:, 0].max(), 'y0': hood[:, 1].min(), 'y1': hood[:, 1].max(), 'hw': hood[:, 2].max()}
BRACKETS = [{'x0': Q[:, 0].min(), 'x1': Q[:, 0].max(), 'y0': Q[:, 1].min(), 'y1': Q[:, 1].max(), 'z0': Q[:, 2].min(), 'z1': Q[:, 2].max()}
            for Q in sorted(isl('03 | Dark anodized metal'), key=lambda Q: Q[:, 2].mean())]
case = isl('Die-cast lower case')
walls = [Q for Q in case if Q[:, 0].max() - Q[:, 0].min() > 80 and Q[:, 2].max() - Q[:, 2].min() < 2]
WALL_TOP = max([Q[:, 1].max() for Q in walls] + [Q[:, 1].max() for Q in isl('Machined edge highlights', lambda lo, hi: hi[0] - lo[0] > 80 and hi[1] < 10)])
WALL_IN = min(np.abs(Q[:, 2]).min() for Q in walls)
pillar = [Q for Q in case if Q[:, 0].max() - Q[:, 0].min() < 2 and Q[:, 2].max() - Q[:, 2].min() > 15]
PILLAR_X = (min(Q[:, 0].min() for Q in pillar), max(Q[:, 0].max() for Q in pillar))
boss = [Q for Q in case if Q[:, 0].max() - Q[:, 0].min() < 4 and Q[:, 2].max() - Q[:, 2].min() < 4 and Q[:, 0].min() > LCB['x0'] - 3]
BOSS_X1 = max(Q[:, 0].max() for Q in boss)
BOSS_XS = sorted({round(float((Q[:, 0].min() + Q[:, 0].max()) / 2), 2) for Q in case
                  if Q[:, 0].max() - Q[:, 0].min() < 4 and Q[:, 2].max() - Q[:, 2].min() < 4})
tab = isl('Pull tab white (coherent, no MSA row)')
TV = np.concatenate(tab)
arms = [Q for Q in tab if Q[:, 2].max() - Q[:, 2].min() < 5]
bar = [Q for Q in tab if Q[:, 2].max() - Q[:, 2].min() > 5]
if len(arms) != 2 or len(bar) != 1:
    fail(f'the pull tab is not two arms and a bar ({len(arms)}, {len(bar)})')
TX0, TX1, TY0, TY1, TZ = TV[:, 0].min(), TV[:, 0].max(), TV[:, 1].min(), TV[:, 1].max(), TV[:, 2].max()
TZI = min(np.abs(Q[:, 2]).min() for Q in arms)              # the arms' inner faces
TXB = bar[0][:, 0].min()                                    # the bar's inner face
M = {'lc_body': {k: round(float(v), 3) for k, v in LCB.items()}, 'port_z': r3(PORT_Z), 'port_axis_y': round(AXIS_Y, 3),
     'old_plate': {k: round(float(v), 3) for k, v in PLATE.items()}, 'old_screws_xz': [r3(s) for s in SCREWS],
     'old_screw_top_y': round(float(SCREW_TOP), 3), 'board': {'top': round(float(BOARD_TOP), 3), 'bottom': round(float(BOARD_BOT), 3),
                                                             'end_x': round(float(BOARD_END), 3), 'half_width': round(float(BOARD_HW), 3)},
     'line_fibers': {str(s): {'mesh': f['name'], 'end': r3(f['end']), 'radius': round(f['r'], 3), 'run_y': round(f['run_y'], 3),
                              'run_z': round(f['run_z'], 3)} for s, f in FIB.items()},
     'itla_case': {k: round(float(v), 3) for k, v in ITLA.items()}, 'itla_lid_bottom_y': round(float(LID_BOT), 3),
     'snout': {k: round(float(v), 3) for k, v in SNOUT.items()}, 'flex_half_width': round(float(FLEX_HW), 3),
     'old_board_connector': {k: round(float(v), 3) for k, v in B2B.items()}, 'tap_glass': {k: round(float(v), 3) for k, v in TAP.items()},
     'tap_mount': {k: round(float(v), 3) for k, v in MOUNT.items()},
     'attach_blocks': [{k: round(float(v), 3) for k, v in a.items()} for a in ATTACH],
     'hood_inside': {k: round(float(v), 3) for k, v in HOOD.items()},
     'latch_brackets': [{k: round(float(v), 3) for k, v in b.items()} for b in BRACKETS],
     'case': {'wall_top': round(float(WALL_TOP), 3), 'wall_inner_z': round(float(WALL_IN), 3), 'pillar_x': r3(PILLAR_X),
              'front_boss_x1': round(float(BOSS_X1), 3), 'boss_x': BOSS_XS},
     'pull_tab': {'x0': round(float(TX0), 3), 'x1': round(float(TX1), 3), 'y0': round(float(TY0), 3), 'y1': round(float(TY1), 3),
                  'half_width': round(float(TZ), 3), 'arms_inner_z': round(float(TZI), 3), 'bar_inner_x': round(float(TXB), 3)},
     'closed_moves_mm': CLOSE, 'apart_moves_mm': APART}
print('COHERENT_PARTS_MEASURE', json.dumps(M), flush=True)

# ------------------------------------------------------------------ building (author space: the GLB's frame in mm)
COL = bpy.context.scene.collection
OBJS = []
CUR = {'piece': None, 'group': None}
PIECES = {}                  # piece -> {'group', 'what', 'chosen': {...}}
ROUND = {}                   # piece -> smallest side count of its round parts


def piece(name, group, what, **chosen):
    CUR.update(piece=name, group=group)
    PIECES[name] = {'group': group, 'what': what, 'chosen_mm': chosen}


def P3(axis, a, u, v):
    return (a, u, v) if axis == 'x' else (v, a, u) if axis == 'y' else (u, v, a)


def mesh_obj(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    COL.objects.link(o)
    return o


def apply_mod(o, m):
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
        bpy.ops.object.modifier_apply(modifier=m.name)


def rbox(name, lo, hi):
    v = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    return mesh_obj(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])


def rprism(name, axis, pts, a0, a1):
    """a 2D outline extruded along an axis; (u, v) is (y, z) for x, (z, x) for y, (x, y) for z"""
    n = len(pts)
    v = [P3(axis, a0, u, w) for u, w in pts] + [P3(axis, a1, u, w) for u, w in pts]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    return mesh_obj(name, v, f)


def rlathe(name, axis, center, prof, n=32, arc=None):
    """a closed loop of (along axis, radius) turned about the axis through center (u, v); radius 0 is on the axis.
    arc=(a0, a1) degrees turns it part of the way and closes the two ends with the loop itself (a split sleeve)."""
    ROUND[CUR['piece']] = min(ROUND.get(CUR['piece'], 999), n)
    full = arc is None
    a0, a1 = (0.0, 2 * pi) if full else (rad(arc[0]), rad(arc[1]))
    steps = n if full else n + 1
    verts, rings = [], []
    for t, r in prof:
        if r < 1e-9:
            rings.append([len(verts)] * steps)
            verts.append(P3(axis, t, center[0], center[1]))
        else:
            ids = []
            for k in range(steps):
                th = a0 + (a1 - a0) * k / n
                ids.append(len(verts))
                verts.append(P3(axis, t, center[0] + r * cos(th), center[1] + r * sin(th)))
            rings.append(ids)
    faces = []
    m = len(prof)
    for i in range(m):
        A, B = rings[i], rings[(i + 1) % m]
        ra, rb = prof[i][1], prof[(i + 1) % m][1]
        if ra < 1e-9 and rb < 1e-9:
            continue
        for k in range(n):
            k2 = (k + 1) % steps if full else k + 1
            if ra < 1e-9:
                faces.append((A[0], B[k], B[k2]))
            elif rb < 1e-9:
                faces.append((A[k], B[0], A[k2]))
            else:
                faces.append((A[k], B[k], B[k2], A[k2]))
    if not full:
        faces.append(tuple(r[0] for r in rings))
        faces.append(tuple(r[-1] for r in reversed(rings)))
    return mesh_obj(name, verts, faces)


def rstrip(name, path, z0, z1, o0, o1):
    """a band along a path in (x, y), from z0 to z1, between two offsets along the path's left normal"""
    n = len(path)
    verts = []
    for i, (x, y) in enumerate(path):
        xa, ya = path[max(i - 1, 0)]
        xb, yb = path[min(i + 1, n - 1)]
        L = hypot(xb - xa, yb - ya)
        nx, ny = -(yb - ya) / L, (xb - xa) / L
        for off in (o0, o1):
            for z in (z0, z1):
                verts.append((x + nx * off, y + ny * off, z))
    faces = []
    for i in range(n - 1):
        a, b = 4 * i, 4 * (i + 1)
        faces += [(a, a + 1, b + 1, b), (a + 2, b + 2, b + 3, a + 3), (a, b, b + 2, a + 2), (a + 1, a + 3, b + 3, b + 1)]
    e = 4 * (n - 1)
    faces += [(0, 2, 3, 1), (e, e + 1, e + 3, e + 2)]
    return mesh_obj(name, verts, faces)


def rellipsoid(name, c, radii, n=32, m=16):
    ROUND[CUR['piece']] = min(ROUND.get(CUR['piece'], 999), n)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=m, radius=1.0)
    for v in bm.verts:
        v.co = Vector((c[0] + v.co.x * radii[0], c[1] + v.co.z * radii[1], c[2] - v.co.y * radii[2]))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    COL.objects.link(o)
    return o


def rrect(u0, u1, v0, v1, r, steps=6):
    pts = []
    for cu, cv, a in ((u1 - r, v1 - r, 0), (u0 + r, v1 - r, 90), (u0 + r, v0 + r, 180), (u1 - r, v0 + r, 270)):
        for s in range(steps + 1):
            th = rad(a + 90 * s / steps)
            pts.append((cu + r * cos(th), cv + r * sin(th)))
    return pts


def boolean(o, others, op='DIFFERENCE'):
    for c in others:
        m = o.modifiers.new('bool', 'BOOLEAN')
        m.operation, m.object, m.solver = op, c, 'EXACT'
        apply_mod(o, m)
        me = c.data
        bpy.data.objects.remove(c, do_unlink=True)
        bpy.data.meshes.remove(me)
    return o


def add(o, mat, bevel=0.0, seg=2, limit=30.0, sharp=50.0):
    """finish a solid (edge radius, smooth shading with sharp edges, face-weighted normals), test it and take it in"""
    if bevel:
        b = o.modifiers.new('edge radius', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, seg, 'ANGLE', rad(limit)
        apply_mod(o, b)
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    open_edges = sum(1 for e in bm.edges if len(e.link_faces) != 2)
    vol = bm.calc_volume(signed=True)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0.0) < rad(sharp)
    bm.to_mesh(me)
    bm.free()
    if open_edges or vol <= 0:
        fail(f'{CUR["piece"]}/{o.name}: not a closed outward solid (open edges {open_edges}, volume {vol:.5f})')
    w = o.modifiers.new('weighted normals', 'WEIGHTED_NORMAL')
    w.keep_sharp, w.weight = True, 50
    apply_mod(o, w)
    o['mat'], o['piece'], o['group'] = mat, CUR['piece'], CUR['group']
    assert mat in LOOKS, mat
    OBJS.append(o)
    return o


def screw(name, x, y0, z, r=0.62, h=0.38):
    """a socket-head screw standing on y0: a turned pan head with a hexagon socket"""
    o = rlathe(name, 'y', (z, x), [(y0, 0), (y0, r), (y0 + h * .55, r), (y0 + h * .78, r * .96), (y0 + h * .93, r * .88), (y0 + h, r * .76), (y0 + h, 0)], 48)
    hr = r * .46
    c = rprism('socket', 'y', [(z + hr * cos(rad(17 + 60 * k)), x + hr * sin(rad(17 + 60 * k))) for k in range(6)], y0 + h * .45, y0 + h + .2)
    boolean(o, [c])
    return add(o, 'Coherent screw steel', .012, 2)


# ---- the duplex LC receptacle --------------------------------------------------------------------------------------
XF, XR, HWID = LCB['x1'], LCB['x0'], PLATE['hw']          # front face, rear face, half width (the old plate's)
LC_Y0, LC_Y1 = PLATE['y1'], LCB['y1']                      # stands on the old plate; as tall as the old body
PLUG, CAV, KEY_W, KEY_H, ROOF = 2.30, 4.20, 1.30, 0.85, 0.85
FL_X = (XF - 2.60, XF - 2.00)
FL_HW = min(HWID + 0.95, min(min(abs(b['z0']), abs(b['z1'])) for b in BRACKETS) - 0.12, TZI - 0.12)   # clear of brackets and tab arms when closed
piece('lc_receptacle', 'board', 'duplex LC receptacle: housing with two ports, latch keyways and windows, a flange; in each port a steel '
      'sleeve holder, a split zirconia sleeve and a 1.25 mm ferrule stub; behind, the holders\' flanges, necks and boots',
      plug_opening=2 * PLUG, cavity_depth=CAV, corner_radius=0.45, keyway=[2 * KEY_W, KEY_H], roof=ROOF, flange_x=r3(FL_X), flange_half_width=round(float(FL_HW), 3),
      ferrule_diameter=1.25, sleeve_outer_diameter=1.68, holder_outer_diameter=2.6, slit_degrees=22)
body = rprism('LC housing', 'y', rrect(-HWID, HWID, XR, XF, .45), LC_Y0, LC_Y1)
boolean(body, [rbox('flange', (FL_X[0], LC_Y0, -FL_HW), (FL_X[1], LC_Y1 + 0.5, FL_HW)),
               rbox('foot', (XR, LC_Y0, -HWID), (XF, LC_Y0 + .6, HWID))], 'UNION')      # a square foot: it covers the old plate to its corners
cuts = []
for zc in PORT_Z:
    cuts.append(rbox('cavity', (XF - CAV, AXIS_Y - PLUG, zc - PLUG), (XF + 1, AXIS_Y + PLUG, zc + PLUG)))
    cuts.append(rbox('mouth', (XF - 0.35, AXIS_Y - PLUG - .2, zc - PLUG - .2), (XF + 1, AXIS_Y + PLUG + .2, zc + PLUG + .2)))
    cuts.append(rbox('keyway', (XF - CAV + .8, AXIS_Y + PLUG - .1, zc - KEY_W), (XF + 1, AXIS_Y + PLUG + KEY_H, zc + KEY_W)))
    cuts.append(rbox('latch window', (XF - 1.5, AXIS_Y + PLUG + .3, zc - KEY_W), (XF - .55, LC_Y1 + 1, zc + KEY_W)))
    cuts.append(rlathe('bore', 'x', (AXIS_Y, zc), [(XR - 1, 0), (XR - 1, 1.28), (XF - CAV + .1, 1.28), (XF - CAV + .1, 0)], 64))
if LC_Y1 - (AXIS_Y + PLUG + KEY_H) < ROOF - 0.02:
    fail(f'LC roof thinner than {ROOF} mm: the old body is lower than this receptacle needs')
boolean(body, cuts)
add(body, 'LC receptacle housing', .08, 3)
SLEEVE_X = (XF - CAV - .75, XF - 1.6)                      # the sleeve's mouth 1.6 mm inside the face, as the old one
for zc in PORT_Z:
    s = -1 if zc < 0 else 1
    holder = [(XR - .55, .90), (XR - .35, .90), (XR - .35, 1.65), (XR - .30, 1.70), (XR - .05, 1.70), (XR, 1.65), (XR, 1.30), (XF - 1.6, 1.30),
              (XF - 1.45, 1.15), (XF - 1.45, .98), (XF - 1.57, .86), (SLEEVE_X[0] - .05, .86), (SLEEVE_X[0] - .05, .20), (XR - .55, .20)]
    add(rlathe('LC sleeve holder', 'x', (AXIS_Y, zc), holder, 64), 'Turned stainless steel', .02, 2)
    add(rlathe('LC split sleeve', 'x', (AXIS_Y, zc), [(SLEEVE_X[0], .625), (SLEEVE_X[0], .84), (SLEEVE_X[1], .84), (SLEEVE_X[1], .625)], 64, (11, 349)),
        'LC sleeve zirconia', .015, 2)
    add(rlathe('LC ferrule stub', 'x', (AXIS_Y, zc), [(SLEEVE_X[0], 0), (SLEEVE_X[0], .625), (XF - 2.15, .625), (XF - 2.0, .47), (XF - 1.98, .30), (XF - 1.97, 0)], 64),
        'LC sleeve zirconia')
    bx0, bx1 = XR - 1.20, XR - .50
    bore = lambda x: .20 + (.46 - .20) * (bx1 - x) / (bx1 - bx0 - .04)
    boot = [(bx1, .78), (bx1 - .26, .72), (bx1 - .30, .66), (bx1 - .36, .66), (bx1 - .40, .70), (bx1 - .58, .62), (bx1 - .66, .57), (bx0, .50),
            (bx0 + .04, bore(bx0 + .04)), (bx1, .20)]
    add(rlathe('LC fiber boot', 'x', (AXIS_Y, zc), boot, 64), 'Fiber boot black')
    V = HW[FIB[s]['name']][0]
    inb = V[(V[:, 0] > bx0) & (V[:, 0] < bx1)]
    over = [float(hypot(p[1] - AXIS_Y, p[2] - zc) - bore(p[0])) for p in inb]
    if over and max(over) > 0:
        fail(f'the line fiber at z {zc:+.1f} leaves the LC boot\'s bore by {max(over):.3f} mm')
    PIECES['lc_receptacle'].setdefault('fiber_in_bore_margin_mm', []).append(round(-max(over), 3) if over else None)
    off = hypot(FIB[s]['end'][1] - AXIS_Y, FIB[s]['end'][2] - zc)
    if off > .1:
        fail(f'the line fiber\'s end is {off:.3f} mm off the port axis at z {zc:+.1f}')

piece('lc_carrier', 'board', 'stamped steel carrier under the receptacle: a tray round the old plate, two cheeks with windows, a deck '
      'between board end and housing with two socket screws over the old screws',
      tray_thickness=0.2, cheek_height=2.9, deck_top_above_plate=0.45, screw_head=[1.56, 0.42])
TY = PLATE['y0'] - .20
RIM = PLATE['y1'] + .02
car = rbox('LC carrier', (PLATE['x0'] - .15, TY, -HWID - .42), (XF + .15, PLATE['y0'] + .02, HWID + .42))
parts = []
for s in (-1, 1):
    z0, z1 = sorted((s * (HWID - .02), s * (HWID + .42)))
    parts.append(rbox('rim', (PLATE['x0'] - .15, TY, z0), (XF + .15, RIM, z1)))
    parts.append(rbox('cheek', (XR, TY, z0), (FL_X[0] - .1, LC_Y0 + 2.9, z1)))
parts.append(rbox('front lip', (XF - .02, TY, -HWID - .42), (XF + .15, RIM, HWID + .42)))
parts.append(rbox('rear lip', (PLATE['x0'] - .15, TY, -HWID - .42), (PLATE['x0'] + .02, RIM, HWID + .42)))
DECK_TOP = PLATE['y1'] + .45
if DECK_TOP < SCREW_TOP + .1:
    fail('the carrier deck does not cover the old screws')
parts.append(rbox('deck', (BOARD_END, PLATE['y1'] - .05, -HWID - .42), (XR + .02, DECK_TOP, HWID + .42)))
boolean(car, parts, 'UNION')
boolean(car, [rbox('window', (XR + .8, LC_Y0 + 1.0, s * (HWID + .2) - .5), (XR + 2.4, LC_Y0 + 2.2, s * (HWID + .2) + .5)) for s in (-1, 1)])
add(car, 'LC carrier steel', .05, 2)
for x, z in SCREWS:
    screw('LC carrier screw', x, DECK_TOP - .02, z, .78, .42)

# ---- the laser package ---------------------------------------------------------------------------------------------
piece('itla_case', 'board', 'laser package case under the existing lid: base, frame and seal ring as a brazed stack, four lugs with socket screws',
      base_height=1.0, seal_ring_height=0.42, braze_groove=[0.08, 0.07], corner_radius=0.3, lug=[2.0, 1.7, 0.6], screw_head=[1.24, 0.38])
ix0, ix1, iy0, iy1, ihw = ITLA['x0'], ITLA['x1'], ITLA['y0'], ITLA['y1'], ITLA['hw']
for nm, ya, yb, inset in (('ITLA base', iy0, iy0 + 1.0, 0), ('ITLA frame', iy0 + 1.08, iy1 - .50, 0), ('ITLA seal ring', iy1 - .42, iy1, 0),
                          ('ITLA core', iy0 + .5, iy1 - .2, .07)):
    add(rprism(nm, 'y', rrect(-ihw + inset, ihw - inset, ix0 + inset, ix1 - inset, .3 - inset * .5), ya, yb), 'ITLA case kovar', .035, 2, 40)
LUG_Z = ihw - 1.3
LUGS = []
for sx, xw in ((-1, ix0), (1, ix1)):
    for sz in (-1, 1):
        xc, zc = xw + sx * .7, sz * LUG_Z
        pts = [(xw - sx * .12, zc - sz * 1.0)] + [(xc + sx * 1.0 * sin(rad(a)), zc - sz * 1.0 * cos(rad(a))) for a in range(0, 181, 10)] + [(xw - sx * .12, zc + sz * 1.0)]
        o = rprism('ITLA lug', 'y', [(z, x) for x, z in pts], iy0, iy0 + .6)
        add(o, 'ITLA case kovar', .05, 2, 40)
        screw('ITLA lug screw', xc, iy0 + .58, zc, .62, .38)
        LUGS.append((round(float(xc), 3), round(float(zc), 3)))
ROUND['itla_case'] = min(ROUND['itla_case'], 36)
if abs(LID_BOT - iy1) > .3:
    fail(f'the lid stands {LID_BOT - iy1:.3f} mm over the case: expected the 0.14 mm gasket line')

piece('itla_snout', 'board', 'fiber snout on the laser package: weld flange, tube and nipple, under a grooved strain-relief boot',
      flange_diameter=2.7, tube_diameter=round(2 * float(SNOUT['r']), 3), nipple_diameter=1.1, boot_length=1.6)
sx, sy, sz_, sr = ITLA['x0'], SNOUT['y'], SNOUT['z'], SNOUT['r']
snout = [(sx + .02, 0), (sx + .02, 1.35), (sx - .27, 1.35), (sx - .35, 1.27), (sx - .35, sr + .06), (sx - .41, sr), (sx - 1.55, sr), (sx - 1.65, sr - .10),
         (sx - 1.65, .58), (sx - 1.70, .55), (sx - 2.55, .55), (sx - 2.55, 0)]
add(rlathe('ITLA fiber snout', 'x', (sy, sz_), snout, 64), 'ITLA snout kovar', .02, 2)
add(rlathe('ITLA snout seal ring', 'x', (sy, sz_), [(sx - .95, sr - .02), (sx - .95, sr + .07), (sx - .90, sr + .10), (sx - .78, sr + .10), (sx - .73, sr + .07), (sx - .73, sr - .02)], 64),
    'ITLA snout kovar')
b1 = sx - 2.0
b0 = TAP['x1'] + .40
bore2 = lambda x: .16 + .06 * (b1 - x) / (b1 - b0)
boot = [(b1, .66), (b1 - .30, .66), (b1 - .34, .60), (b1 - .40, .60), (b1 - .44, .63), (b1 - .60, .60), (b1 - .64, .54), (b1 - .70, .54), (b1 - .74, .57),
        (b1 - .90, .53), (b1 - .94, .47), (b1 - 1.00, .47), (b1 - 1.04, .50), (b0 + .08, .38), (b0 + .02, .34), (b0, .28), (b0 + .04, bore2(b0 + .04)), (b1, .16)]
add(rlathe('ITLA fiber boot', 'x', (sy, sz_), boot, 64), 'Fiber boot black')
inb = CW[(CW[:, 0] > b0) & (CW[:, 0] < b1)]
over = [float(hypot(p[1] - sy, p[2] - sz_) - bore2(p[0])) for p in inb]
if over and max(over) > 0:
    fail(f'the laser\'s fiber leaves its boot\'s bore by {max(over):.3f} mm')
PIECES['itla_snout']['fiber_in_bore_margin_mm'] = round(-max(over), 3) if over else None

FT_Y = (iy0 + 2.35, iy0 + 2.95)
FT_HW = FLEX_HW + .8
FLEX_T, NTR, PITCH = .12, 14, .32
RX0, RX1 = B2B['x0'] - .15, B2B['x1'] + .15
REC_TOP = B2B['y1'] + .06
PLUG_TOP = REC_TOP + .22
YU = FT_Y[1] + .02 + FLEX_T / 2
YL = PLUG_TOP + FLEX_T / 2
FOLD_R = (YU - YL) / 2
XB = B2B['x1'] + .75
piece('itla_flex', 'board', 'ceramic feedthrough with gold pads in the laser package\'s end wall, a flex tail soldered to it and folded back in a C '
      'onto a board-to-board plug with a stiffener, in a receptacle with contact tails and hold-downs built round the old connector block',
      feedthrough_shelf=[0.9, 0.6, round(2 * float(FT_HW), 2)], flex_thickness=FLEX_T, fold_radius=round(float(FOLD_R), 3), traces=NTR, trace_pitch=PITCH,
      contact_pitch=0.35, plug_height=0.38)
add(rbox('ITLA feedthrough', (ix1 - .3, FT_Y[0], -FT_HW), (ix1 + .9, FT_Y[1], FT_HW)), 'Alumina ceramic', .04, 2)
add(rbox('ITLA feedthrough braze', (ix1 - .05, FT_Y[0] - .12, -FT_HW - .12), (ix1 + .07, FT_Y[1] + .12, FT_HW + .12)), 'Gold metallization', .03, 2)
for k in range(NTR):
    z = (k - (NTR - 1) / 2) * PITCH
    add(rbox('ITLA feedthrough pad', (ix1 + .14, FT_Y[1] - .03, z - .09), (ix1 + .86, FT_Y[1] + .02, z + .09)), 'Gold metallization', .008, 1)
path = [(ix1 + .42, YU), (XB, YU)] + [(XB + FOLD_R * sin(rad(a)), (YU + YL) / 2 + FOLD_R * cos(rad(a))) for a in range(6, 180, 6)] + [(XB, YL), (RX0 - .05, YL)]
add(rstrip('ITLA flex tail', path, -FLEX_HW, FLEX_HW, -FLEX_T / 2, FLEX_T / 2), 'Flex polyimide', .02, 2, 60, 35)
ROUND['itla_flex'] = 60
for k in range(NTR):
    z = (k - (NTR - 1) / 2) * PITCH
    add(rstrip('ITLA flex trace', path[:1] + [(path[0][0] + .05, YU)] + path[1:-1] + [(path[-1][0] + .1, YL)], z - .075, z + .075, FLEX_T / 2 - .01, FLEX_T / 2 + .008),
        'Flex copper trace', 0, 2, 30, 35)
add(rbox('Flex stiffener', (RX0 - .05, YL + FLEX_T / 2 - .01, -FLEX_HW), (RX1 + .05, YL + FLEX_T / 2 + .2, FLEX_HW)), 'Turned stainless steel', .03, 2)
add(rbox('Board connector plug', (B2B['x0'] - .05, REC_TOP - .16, -B2B['hw'] + .05), (B2B['x1'] + .05, PLUG_TOP + .01, B2B['hw'] - .05)), 'Connector LCP black', .04, 2)
add(rbox('Board connector receptacle', (RX0, B2B['y0'], -B2B['hw'] - .15), (RX1, REC_TOP, B2B['hw'] + .15)), 'Connector LCP black', .05, 2)
NC = 14
for k in range(NC):
    z = (k - (NC - 1) / 2) * .35
    for xa, xb in ((RX0 - .22, RX0 + .02), (RX1 - .02, RX1 + .22)):
        add(rbox('Board connector tail', (xa, B2B['y0'], z - .06), (xb, B2B['y0'] + .09, z + .06)), 'Gold metallization', .01, 1)
for s in (-1, 1):
    z0, z1 = sorted((s * (B2B['hw'] + .13), s * (B2B['hw'] + .42)))
    add(rbox('Board connector hold-down', ((RX0 + RX1) / 2 - .32, B2B['y0'], z0), ((RX0 + RX1) / 2 + .32, B2B['y0'] + .3, z1)), 'Turned stainless steel', .03, 2)

# ---- the splitter --------------------------------------------------------------------------------------------------
piece('cw_splitter', 'board', 'splitter between the laser and the two photonic dies: steel housing with a welded lid on a ceramic pedestal with an '
      'adhesive fillet, an input nipple, an epoxy bead where the two fibers leave',
      housing=[round(float(TAP['x1'] - TAP['x0']), 2), 1.36, 1.9], pedestal_margin=0.13, nipple_diameter=0.68)
HY0, HY1, HHW = sy - .68, sy + .68, .95
add(rbox('Splitter housing', (TAP['x0'], HY0, -HHW), (TAP['x1'], HY1, HHW)), 'Turned stainless steel', .12, 3)
add(rbox('Splitter lid', (TAP['x0'] + .18, HY1 - .03, -HHW + .16), (TAP['x1'] - .18, HY1 + .07, HHW - .16)), 'Turned stainless steel', .03, 2)
add(rlathe('Splitter input nipple', 'x', (sy, sz_), [(TAP['x1'] - .06, .15), (TAP['x1'] - .06, .34), (TAP['x1'] + .22, .34), (TAP['x1'] + .28, .28), (TAP['x1'] + .28, .15)], 32),
    'Turned stainless steel')
add(rbox('Splitter output block', (TAP['x0'] - .26, sy - .30, -.82), (TAP['x0'] + .06, sy + .30, .82)), 'Turned stainless steel', .1, 3)
add(rellipsoid('Splitter output bead', (TAP['x0'] - .27, sy - .01, 0), (.24, .27, .76)), 'Fiber epoxy')
add(rbox('Splitter pedestal', (MOUNT['x0'] - .13, MOUNT['y0'], -MOUNT['hw'] - .13), (MOUNT['x1'] + .13, HY0 + .03, MOUNT['hw'] + .13)), 'Alumina ceramic', .06, 2)
add(rbox('Splitter adhesive', (MOUNT['x0'] - .36, MOUNT['y0'], -MOUNT['hw'] - .36), (MOUNT['x1'] + .36, MOUNT['y0'] + .14, MOUNT['hw'] + .36)), 'Fiber epoxy', .1, 3)
ex = CW[(CW[:, 0] > TAP['x0'] - .52) & (CW[:, 0] < TAP['x0'] - .02)]
if len(ex) and (np.abs(ex[:, 2]).max() > .76 or np.abs(ex[:, 1] - sy).max() > .27):
    NOTES.append(f'the split fibers leave the splitter\'s bead {np.abs(ex[:, 2]).max():.2f} mm off the axis (bead half width 0.76)')

# ---- the fiber blocks at the photonic dies ---------------------------------------------------------------------------
piece('fiber_blocks', 'board', 'fiber block at each photonic die\'s port: glass V-groove base and lid, an epoxy bead on the fiber behind the lid, '
      'beads of squeezed-out epoxy at the die facet, a ceramic riser on the board under the part that overhangs the die\'s carrier', base_length=1.0, lid_length=0.62, half_width=0.5, bead=[0.48, 0.34, 0.52])
for a in ATTACH:
    zc, fy = a['zc'], a['fy']
    add(rbox('Fiber block base', (a['x0'], a['y0'], zc - .5), (a['x0'] + 1.0, fy + .01, zc + .5)), 'Fiber block glass', .03, 2)
    add(rbox('Fiber block lid', (a['x0'], fy - .01, zc - .46), (a['x0'] + .62, fy + .34, zc + .46)), 'Fiber block glass', .03, 2)
    add(rellipsoid('Fiber block bead', (a['x0'] + .80, fy + .04, (a['fz'] + a['fz_rear']) / 2), (.24, .17, .26), 24, 12), 'Fiber epoxy')
    add(rellipsoid('Fiber block facet bead', (a['x0'] + .01, fy + .335, zc), (.05, .035, .42), 24, 12), 'Fiber epoxy')
    for s in (-1, 1):
        add(rellipsoid('Fiber block facet bead', (a['x0'] + .01, (a['y0'] + fy + .34) / 2, zc + s * .465), (.05, (fy + .34 - a['y0']) / 2 - .06, .035), 24, 12), 'Fiber epoxy')
    car_ = [Q for Q in isl('Package ceramic') if abs(Q[:, 1].max() - a['y0']) < .03 and Q[:, 2].min() < zc < Q[:, 2].max() and Q[:, 0].max() > a['x0']]
    if len(car_) != 1:
        fail(f'fiber block at z {zc:+.2f}: expected one carrier under it, found {len(car_)}')
    else:                                                  # the block overhangs its die's carrier: a riser on the board carries the rest
        cx1 = float(car_[0][:, 0].max())
        add(rbox('Fiber block riser', (cx1, BOARD_TOP, zc - .5), (a['x0'] + 1.0, a['y0'] + .01, zc + .5)), 'Alumina ceramic', .03, 2)
        PIECES['fiber_blocks'].setdefault('carrier_end_x', []).append(round(cx1, 3))

# ---- clips under the line fibers -------------------------------------------------------------------------------------
CLIP_X = [x for x in (5.0, 18.0, 24.5, 31.0) if all(abs(x - b) > 2.0 for b in BOSS_XS)]
piece('fiber_clips', 'board', 'snap-in saddle clips that carry the two line fibers along the board beside the laser package',
      clip=[1.2, 1.1, 'to 0.4 over the fiber'], at_x=CLIP_X)
for s, f in FIB.items():
    V = HW[f['name']][0]
    for xc in CLIP_X:
        loc = V[np.abs(V[:, 0] - xc) < 1.2]
        if len(loc) < 4:                                   # a straight run has few rings: take the run's own height
            fy, fz = f['run_y'], f['run_z']
        else:
            fy, fz = float((loc[:, 1].min() + loc[:, 1].max()) / 2), float((loc[:, 2].min() + loc[:, 2].max()) / 2)
        if abs(fy - f['run_y']) > .05 or abs(fz - f['run_z']) > .08:
            fy, fz = f['run_y'], f['run_z']
        c, r, yb = f['r'] + .03, f['r'], BOARD_TOP
        half = [(.55, yb), (.55, yb + .30), (.40, yb + .42), (.40, fy + .30), (.30, fy + .40), (.09, fy + .40), (.09, fy + .28), (c, fy + .18), (c, fy - r - .02)]
        prof = half + [(-u, v) for u, v in reversed(half)]
        add(rprism('Fiber clip', 'x', [(v, fz + u) for u, v in prof], xc - .6, xc + .6), 'Fiber clip polymer', .025, 2)

# ---- the top housing's nose -------------------------------------------------------------------------------------------
YO = LC_Y1 + (CLOSE['board'] - CLOSE['cover']) + .12       # the opening's top: 0.12 mm over the receptacle when closed
ZO = HWID + .12
BX = (HOOD['x1'] - .78, HOOD['x1'] - .10)
ZN, YN = WALL_IN - .10, WALL_TOP - CLOSE['cover'] + .05     # the foot's notch over the case wall when closed
ZOUT, YTOP, YB = HOOD['hw'] + .08, HOOD['y1'] + .08, HOOD['y0']
piece('nose_bezel', 'cover', 'bezel across the top housing\'s open nose: closes the hood round the LC receptacle (its opening comes down over the '
      'receptacle when the module closes), foot notched over the case walls',
      plate_x=r3(BX), opening_half_width=round(float(ZO), 3), opening_top_y=round(float(YO), 3), closed_clearance_over_receptacle=0.12,
      corner_radius=0.4, rim=[0.45, 0.10])
if BX[0] < PILLAR_X[1] + .05:
    fail('the bezel would stand in the case\'s front pillars when closed')
if YO > YTOP - 1.0:
    fail('the bezel\'s band over the opening is under 1 mm')
ro = .4
arc_l = [(-ZO + ro - ro * cos(rad(a)), YO - ro + ro * sin(rad(a))) for a in range(0, 91, 15)]
arc_r = [(ZO - ro + ro * sin(rad(a)), YO - ro + ro * cos(rad(a))) for a in range(0, 91, 15)]
outline = [(-ZO, YB)] + arc_l + arc_r + [(ZO, YB), (ZN, YB), (ZN, YN), (ZOUT, YN), (ZOUT, YTOP), (-ZOUT, YTOP), (-ZOUT, YN), (-ZN, YN), (-ZN, YB)]
add(rprism('Nose bezel', 'x', [(y, z) for z, y in outline], BX[0], BX[1]), 'Nose bezel nickel', .1, 3)
RW = .45                                                    # a raised rim round the opening, 0.1 mm proud: the port frame
orim = [(-ZO - RW, YB)] + [(-ZO + ro - (ro + RW) * cos(rad(a)), YO - ro + (ro + RW) * sin(rad(a))) for a in range(0, 91, 15)] + \
       [(ZO - ro + (ro + RW) * sin(rad(a)), YO - ro + (ro + RW) * cos(rad(a))) for a in range(0, 91, 15)] + [(ZO + RW, YB)]
irim = [(ZO, YB)] + list(reversed(arc_r)) + list(reversed(arc_l)) + [(-ZO, YB)]
add(rprism('Nose bezel rim', 'x', [(y, z) for z, y in orim + irim], BX[1] - .05, BX[1] + .10), 'Nose bezel nickel', .04, 2)
ROUND['nose_bezel'] = 24
if BX[1] + .10 > HW['Satin nickel lifted cover'][0][:, 0].max():
    fail('the bezel rim stands out of the hood')

piece('latch_hangers', 'cover', 'angle from each pull-tab latch bracket up to the hood\'s roof, between the case\'s front boss and pillar',
      foot_height=0.35, post_width=0.65)
HX = (BOSS_X1 + .10, PILLAR_X[0] - .10)
for b in BRACKETS:
    s = 1 if b['z0'] > 0 else -1
    zin = min(abs(b['z0']), abs(b['z1'])) + .15
    zw = WALL_IN - .04
    zp = zw - .65
    y0 = b['y1'] - .02
    prof = [(zin, y0), (zw, y0), (zw, YTOP - .02), (zp, YTOP - .02), (zp, y0 + .37), (zin, y0 + .37)]
    add(rprism('Latch hanger', 'x', [(y, s * z) for z, y in prof], HX[0], HX[1]), 'Nose latch hanger', .05, 2)
if HX[1] - HX[0] < .6:
    fail('no room for the latch hangers between boss and pillar')

# ---- the pull tab: the same tab, with round rounds -------------------------------------------------------------------
piece('pull_tab', 'cover', 'the pull tab in the old tab\'s own outline and section (two arms and a bar, as the site draws it), with true rounds in '
      'place of its facets and molded grip ribs on the bar', outer_corner_radius=2.0, inner_corner_radius=1.0, edge_radius=0.45, ribs=[5, 0.28, 0.12])
RO, RI = 2.0, 1.0
tab_o = [(TX0, -TZ)] + [(TX1 - RO + RO * sin(rad(a)), -TZ + RO - RO * cos(rad(a))) for a in range(0, 91, 10)] + \
        [(TX1 - RO + RO * cos(rad(a)), TZ - RO + RO * sin(rad(a))) for a in range(0, 91, 10)] + [(TX0, TZ), (TX0, TZI)] + \
        [(TXB - RI + RI * sin(rad(a)), TZI - RI + RI * cos(rad(a))) for a in range(0, 91, 10)] + \
        [(TXB - RI + RI * cos(rad(a)), -TZI + RI - RI * sin(rad(a))) for a in range(0, 91, 10)] + [(TX0, -TZI)]
add(rprism('Pull tab', 'y', [(z, x) for x, z in tab_o], TY0, TY1), 'Pull tab white HD', .45, 5)
ROUND['pull_tab'] = 36
for k in range(5):
    x = (TXB + TX1) / 2 - 1.34 + k * .60
    for ya, yb in ((TY1 - .06, TY1 + .12), (TY0 - .12, TY0 + .06)):
        add(rbox('Pull tab grip rib', (x, ya, -TZI + .6), (x + .28, yb, TZI - .6)), 'Pull tab white HD', .08, 3)

# ------------------------------------------------------------------ checks
def obj_arrays(o):
    me = o.data
    V = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', V)
    V = V.reshape(-1, 3)
    me.calc_loop_triangles()
    T = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
    me.loop_triangles.foreach_get('vertices', T)
    return V, T.reshape(-1, 3)


KIT = []
for o in OBJS:
    V, T = obj_arrays(o)
    KIT.append({'o': o, 'name': o.name, 'piece': o['piece'], 'group': o['group'], 'mat': o['mat'], 'V': V, 'T': T, 'lo': V.min(0), 'hi': V.max(0),
                'bvh': bvh_of(V, T), 'tris': len(T)})
TOTAL = sum(k['tris'] for k in KIT)
if TOTAL > BUDGET:
    fail(f'{TOTAL} triangles: over the budget of {BUDGET}')
for p, n in ROUND.items():
    if n < 24:
        fail(f'{p}: a round part with {n} sides')
KEPT = {key: v for key, v in HWX.items() if key[1] not in HIDE}
KEPT_BVH = {key: (bvh_of(*v), v[0].min(0), v[0].max(0)) for key, v in KEPT.items()}


def boxes_near(lo1, hi1, lo2, hi2, pad=0.0):
    return bool(np.all(lo1 - pad <= hi2) and np.all(lo2 - pad <= hi1))


def touches(a_bvh, aV, alo, ahi, b_bvh, bV, blo, bhi):
    if not boxes_near(alo, ahi, blo, bhi, TOUCH):
        return False
    if a_bvh.overlap(b_bvh):
        return True
    for V, lo, hi, other in ((aV, blo, bhi, b_bvh), (bV, alo, ahi, a_bvh)):
        near = V[np.all((V >= lo - TOUCH) & (V <= hi + TOUCH), axis=1)]
        for p in near:
            if other.find_nearest(Vector(p), TOUCH)[0] is not None:
                return True
    return False


ENTERS, CLOSED_ENTERS, CLUSTERS = [], [], []
if CHECK:
    # nothing passes through what stays (at rest), and what does in the closed pose
    for k in KIT:
        for (g, m), (bvh, lo, hi) in KEPT_BVH.items():
            if boxes_near(k['lo'], k['hi'], lo, hi):
                n = len(k['bvh'].overlap(bvh))
                if n:
                    ok = (k['piece'], m) in ALLOWED
                    ENTERS.append({'piece': k['piece'], 'solid': k['name'], 'mesh': m, 'mesh_group': g, 'crossing_triangle_pairs': n,
                                   'by_design': ALLOWED.get((k['piece'], m))})
                    if not ok:
                        fail(f'{k["piece"]}/{k["name"]} passes through {m} ({n} triangle pairs)')
    for grp in ('board', 'cover'):
        shift = (0, CLOSE[grp], 0)
        for k in [k for k in KIT if k['group'] == grp]:
            kb = None
            for (g, m), v in KEPT.items():
                if g == grp:
                    continue
                d = np.array([0, CLOSE[g], 0])
                if boxes_near(k['lo'] + shift, k['hi'] + shift, v[0].min(0) + d, v[0].max(0) + d):
                    kb = kb or bvh_of(k['V'], k['T'], shift)
                    n = len(kb.overlap(bvh_of(v[0], v[1], d)))
                    if n:
                        CLOSED_ENTERS.append({'piece': k['piece'], 'solid': k['name'], 'mesh': m, 'mesh_group': g, 'crossing_triangle_pairs': n})
    for a in [k for k in KIT if k['group'] == 'board']:     # kit against kit across groups, closed
        for b in [k for k in KIT if k['group'] == 'cover']:
            sa, sb = np.array([0, CLOSE['board'], 0]), np.array([0, CLOSE['cover'], 0])
            if boxes_near(a['lo'] + sa, a['hi'] + sa, b['lo'] + sb, b['hi'] + sb):
                n = len(bvh_of(a['V'], a['T'], sa).overlap(bvh_of(b['V'], b['T'], sb)))
                if n:
                    fail(f'closed: {a["piece"]}/{a["name"]} crosses {b["piece"]}/{b["name"]} ({n} triangle pairs)')
    # nothing floats
    parent = list(range(len(KIT)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i, a in enumerate(KIT):
        for j in range(i + 1, len(KIT)):
            b = KIT[j]
            if a['group'] == b['group'] and find(i) != find(j) and touches(a['bvh'], a['V'], a['lo'], a['hi'], b['bvh'], b['V'], b['lo'], b['hi']):
                parent[find(j)] = find(i)
    for root in sorted({find(i) for i in range(len(KIT))}):
        members = [KIT[i] for i in range(len(KIT)) if find(i) == root]
        grp = members[0]['group']
        carried = sorted({m for k in members for (g, m), (bvh, lo, hi) in KEPT_BVH.items()
                          if g == grp and touches(k['bvh'], k['V'], k['lo'], k['hi'], bvh, KEPT[(g, m)][0], lo, hi)})
        CLUSTERS.append({'pieces': sorted({k['piece'] for k in members}), 'solids': len(members), 'group': grp, 'carried_by': carried})
        if not carried:
            fail(f'floating: {sorted({k["name"] for k in members})[:6]} touch no existing hardware of group {grp}')
    # covered stand-ins cannot be seen
    allV, allT, base = [], [], 0
    covered_meshes = {'Machined edge highlights', 'Recessed mechanical seams', 'Molded active package', 'Package ceramic'}
    for k in KIT:
        allV.append(k['V']); allT.append(k['T'] + base); base += len(k['V'])
    for name, (V, T) in HW.items():
        if name not in HIDE and name not in covered_meshes:
            allV.append(V); allT.append(T + base); base += len(V)
    blockers = bvh_of(np.concatenate(allV), np.concatenate(allT))
    dirs = [Vector(d).normalized() for d in [(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if (x, y, z) != (0, 0, 0)]]
    COVERED = []
    for what, by, sets in (('old LC plate', 'lc_carrier', [old_plate]), ('old LC plate screws and slots', 'lc_carrier', old_screws + old_slots),
                           ('old board connector block', 'itla_flex', [old_b2b]), ('old tap mount', 'cw_splitter', [old_mount])):
        seen, n = 0, 0
        for Q in sets:
            c = (Q.min(0) + Q.max(0)) / 2
            for p in Q:
                q = Vector(p + (c - p) / max(np.linalg.norm(c - p), 1e-9) * .02)
                n += 1
                if any(blockers.ray_cast(q, d)[0] is None for d in dirs):
                    seen += 1
        COVERED.append({'what': what, 'covered_by': by, 'sample_points': n, 'visible': seen})
        if seen:
            fail(f'{what}: {seen} of {n} sample points can be seen past {by}')

# ------------------------------------------------------------------ writing
def make_mat(name):
    col, metal, rough, _ = LOOKS[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (*col, 1.0)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = rough
    m.use_backface_culling = True
    return m


for k in KIT:                # per piece, before the solids are joined by material
    p = PIECES[k['piece']]
    p['triangles'] = p.get('triangles', 0) + k['tris']
    p.setdefault('materials', {})
    p['materials'][k['mat']] = p['materials'].get(k['mat'], 0) + k['tris']
    lo, hi = p.get('_lo'), p.get('_hi')
    p['_lo'] = k['lo'] if lo is None else np.minimum(lo, k['lo'])
    p['_hi'] = k['hi'] if hi is None else np.maximum(hi, k['hi'])
for p in PIECES.values():
    p['bounds_m'] = {'lo': [round(float(v) / 1000, 6) for v in p.pop('_lo')], 'hi': [round(float(v) / 1000, 6) for v in p.pop('_hi')]}
    p['round_sides_min'] = None
for name, n in ROUND.items():
    PIECES[name]['round_sides_min'] = n

TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))) @ Matrix.Scale(0.001, 4)
MATS = {name: make_mat(name) for name in LOOKS}
WRITTEN = {}
if FAIL:
    print('COHERENT_PARTS_FAIL', len(FAIL), 'failure(s): nothing written')
    raise SystemExit(1)
OUT.mkdir(parents=True, exist_ok=True)
for grp, fname in FILES.items():
    made = []
    for mat in LOOKS:
        objs = [k['o'] for k in KIT if k['group'] == grp and k['mat'] == mat]
        if not objs:
            continue
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            with bpy.context.temp_override(object=objs[0], active_object=objs[0], selected_objects=objs, selected_editable_objects=objs):
                bpy.ops.object.join()
        o = objs[0]
        o.name = mat
        o.data.name = mat
        o.data.transform(TO_BLENDER)
        o.data.materials.clear()
        o.data.materials.append(MATS[mat])
        made.append(o)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in made:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / fname), export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_materials='EXPORT', export_extras=False)
    WRITTEN[grp] = {'file': fname, 'group': grp, 'moves_with': f'Explode_{grp}', 'apart_move_mm': [0, APART[grp], 0], 'closed_move_mm': [0, CLOSE[grp], 0],
                    'meshes': {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in made},
                    'triangles': sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in made)}
    for o in made:           # out of the way of the next file's names
        o.name = f'{grp} | {o.name}'
        o.data.name = o.name


def hide_entry(name):
    V = HW[name][0] / 1000.0
    grp = next(g for g, m in HWX if m == name)
    return {'mesh': name, 'group': grp, 'in_grouped_copy': f'EXPLODE {grp} | {name}', 'whole_mesh': True, 'replaced_by': HIDE[name],
            'bounds_m': {'lo': [round(float(v), 6) for v in V.min(0)], 'hi': [round(float(v), 6) for v in V.max(0)]},
            'triangles': int(len(HW[name][1]))}


def cover_entry(mesh, Q, by, what):
    return {'mesh': mesh, 'whole_mesh': False, 'what': what, 'covered_by': by, 'hide': False,
            'why_not_hidden': 'shares its mesh with parts that stay; the piece is built round it',
            'bounds_m': {'lo': [round(float(v) / 1000, 6) for v in Q.min(0)], 'hi': [round(float(v) / 1000, 6) for v in Q.max(0)]}}


KITJSON = {
    'kit': 'side-coherent-parts', 'written': '12/09/2026', 'by': 'Tools/blender_hd/coherent_parts_kit_hd.py',
    'frame': 'the frame and units of SourceArt/hd/assets/side/coherent-hardware.glb: metres, +Y up; place every mesh with the transform of the '
             "level's existing hardware, no offset",
    'files': list(WRITTEN.values()),
    'triangles': TOTAL, 'triangle_budget': BUDGET,
    'hide': [hide_entry(n) for n in HIDE],
    'covered_not_hidden': [cover_entry('Machined edge highlights', old_plate, 'lc_carrier', 'the old LC plate')] +
                          [cover_entry('Machined edge highlights', Q, 'lc_carrier', 'an old LC plate screw') for Q in old_screws] +
                          [cover_entry('Recessed mechanical seams', Q, 'lc_carrier', "an old LC plate screw's slot") for Q in old_slots] +
                          [cover_entry('Molded active package', old_b2b, 'itla_flex', 'the old board-to-board connector block'),
                           cover_entry('Package ceramic', old_mount, 'cw_splitter', "the old fused tap's mount")],
    'pieces': PIECES,
    'looks': {n: {'base_color_linear': list(c), 'metallic': m, 'roughness': r, 'finish': f, **({'note': LOOK_NOTES[n]} if n in LOOK_NOTES else {})}
              for n, (c, m, r, f) in LOOKS.items()},
    'measured': M,
    'measured_vs_chosen': 'everything under "measured" is read from coherent-hardware.glb, ue_if_close.py and explode-coherent-side.json at run '
                          'time; each piece\'s "chosen_mm" lists the proportions that are the modeler\'s (representative parts)',
    'checks': {'ran': CHECK, 'enters': ENTERS, 'closed_pose': CLOSED_ENTERS, 'clusters': CLUSTERS, 'covered': COVERED if CHECK else [],
               'failures': []},
    'notes': NOTES,
    'not_replaced': [
        {'what': "the pull tab's two latch brackets", 'why': "plain dark blocks, kept: the tab's arms end in them and the new hangers carry them"},
        {'what': "the lower case's front pillars and sill", 'why': "plain blocks, but part of the case's one mesh ('Die-cast lower case'), and the receptacle's flange stands behind them when closed"},
        {'what': "the laser's lid, label and bars", 'why': "kept: they carry the level's fine Nanite grid (chain.json) and read well; the case under them is new"},
        {'what': 'the line and laser fibers themselves', 'why': 'their route is the level\'s; the kit gives them ends, a splitter and clips'},
        {'what': 'the light paths that end in the air in front of the receptacle', 'why': 'flows, not hardware'},
        {'what': 'the lid\'s banded ramp, blown-out nose and label, tiled underside', 'why': 'shading faults, not geometry'},
        {'what': "the closed pose: the board's front end still sinks into the case's sill and floor, and the laser into the top housing",
         'why': "the level's own closed moves; the kit's pieces follow the parts they replace (checks.closed_pose lists what crosses)"},
    ],
    'placement': {
        'board file': 'attach to Explode_board (IF.Rider), as ue_if_rack_feed.py does with the shelf-side pieces; closed it moves -11.9 mm, apart +13 mm',
        'cover file': 'attach to Explode_cover; closed it moves -31.7 mm, apart +36.6 mm. The bezel\'s opening is cut for the closed pose: '
                      '0.12 mm over the receptacle\'s roof and beside its walls',
        'hide': 'hide each mesh under "hide" in the level AND its twin in the grouped copy (the take-apart shows the twins)',
    },
}
(OUT / 'kit.json').write_text(json.dumps(KITJSON, indent=1), encoding='utf-8')
print('COHERENT_PARTS_WRITTEN', json.dumps({g: (w['file'], w['triangles']) for g, w in WRITTEN.items()}), 'total', TOTAL, flush=True)
for name, p in PIECES.items():
    print('COHERENT_PARTS_PIECE', name, p['group'], p['triangles'], flush=True)

# ------------------------------------------------------------------ previews: the written files beside the hardware
if PREVIEW:
    PREVIEW.mkdir(parents=True, exist_ok=True)

    def B(p):
        return Vector((p[0], -p[2], p[1])) * 0.001

    def stage(grouped):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        hw = [o for o in import_glb(EX_GLB if grouped else HW_GLB) if o.type == 'MESH']
        kit = {g: [o for o in import_glb(OUT / f) if o.type == 'MESH'] for g, f in FILES.items()}
        for o in hw:
            for m in o.data.materials:
                if m:
                    m.use_backface_culling = True
        sc.render.engine = 'CYCLES'
        sc.cycles.samples = SAMPLES
        sc.cycles.use_denoising = True
        if DEVICE == 'gpu':
            try:
                prefs = bpy.context.preferences.addons['cycles'].preferences
                for kind in ('OPTIX', 'CUDA'):
                    prefs.compute_device_type = kind
                    prefs.get_devices()
                    if any(dv.type == kind for dv in prefs.devices):
                        for dv in prefs.devices:
                            dv.use = dv.type == kind
                        sc.cycles.device = 'GPU'
                        break
            except Exception as e:
                print('COHERENT_PARTS_PREVIEW gpu not used:', e)
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1920, 1080, 100
        sc.render.image_settings.file_format = 'PNG'
        world = bpy.data.worlds.new('w')
        try:
            world.use_nodes = True
        except Exception:
            pass
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.44, 0.48, 1)
        world.node_tree.nodes['Background'].inputs[1].default_value = 0.10
        sc.world = world
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.exposure = float(OPTS.get('exposure', '0'))
        floor = bpy.data.objects.new('floor', bpy.data.meshes.new('floor'))
        floor.data.from_pydata([B(p) for p in ((-400, -3, -400), (400, -3, -400), (400, -3, 400), (-400, -3, 400))], [], [(0, 3, 2, 1)])
        fm = bpy.data.materials.new('floor')
        try:
            fm.use_nodes = True
        except Exception:
            pass
        bs = next(n for n in fm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bs.inputs['Base Color'].default_value = (0.05, 0.052, 0.056, 1)
        bs.inputs['Roughness'].default_value = 0.6
        floor.data.materials.append(fm)
        sc.collection.objects.link(floor)

        def light(loc, tgt, energy, size):
            L = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
            L.data.energy, L.data.size = energy, size
            L.location = B(loc)
            L.rotation_euler = (B(tgt) - B(loc)).to_track_quat('-Z', 'Y').to_euler()
            sc.collection.objects.link(L)
        light((70, 170, -90), (10, 15, 0), 0.75, 0.12)
        light((-90, 120, 110), (0, 15, 0), 0.40, 0.16)
        light((140, 60, 60), (30, 15, 0), 0.40, 0.10)
        light((20, 200, 10), (20, 15, 0), 0.30, 0.20)
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        sc.collection.objects.link(cam)
        sc.camera = cam
        cam.data.clip_start, cam.data.clip_end = 0.0005, 5.0
        return sc, cam, hw, kit

    def shoot(sc, cam, name, view):
        cam.location = B(view[0])
        cam.rotation_euler = (B(view[1]) - B(view[0])).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = view[2]
        sc.render.filepath = str(PREVIEW / name)
        bpy.ops.render.render(write_still=True)
        print('COHERENT_PARTS_STILL', name, flush=True)

    side = json.loads(SIDECAR.read_text(encoding='utf-8')) if SIDECAR.exists() else {}
    hs = {k: v['view'] for layer in side.get('hotspots', {}).values() for k, v in layer.items() if v.get('view')}

    def app(part, lens, fallback):
        v = hs.get(part)
        return ([c * 1000 for c in v['pos']], [c * 1000 for c in v['target']], lens) if v else fallback
    LCX = (XF + XR) / 2
    ALLV = {
        'lc': app('lc', 30, ((61.5, 34.5, -22), (43.5, 18.5, 0), 30)),
        'lc_close': ((XF + 13, AXIS_Y + 8.5, -11.0), (XF - 1.6, AXIS_Y - .2, -.4), 50),
        'lc_front': ((XF + 16, AXIS_Y + 2.2, 2.5), (XF, AXIS_Y, 0), 60),
        'lc_rear': ((XR - 10, AXIS_Y + 5.5, 13.5), (XR - .6, AXIS_Y - 1.2, .3), 45),
        'itla': app('itla', 24, ((11.1, 35.5, 30), (20.1, 21, 0), 24)),
        'itla_snout': ((ITLA['x0'] - 11, 24, 11), (ITLA['x0'] - 2.5, 15.6, .5), 55),
        'itla_flex': ((ITLA['x1'] + 9, 23.5, -9.5), (ITLA['x1'] + 1.6, 15.3, 0), 55),
        'fiber_blocks': ((1.5, 19.5, -11.0), (-4.6, 14.3, -4.2), 60),
        'cdm': app('cdm', 30, ((-5.4, 28, -29), (-11.9, 15, -6), 30)),
        'pluggable': app('pluggable', 30, ((63.7, 54.5, 46), (37.7, 20.5, 0), 30)),
        'nose_front': ((HOOD['x1'] + 34, 31, -20), (HOOD['x1'] + 2, 37.5, 0), 45),
        'overview': ((28.3 + 9.3, 120, 95), (0, 18, 0), 60),
    }
    names = list(ALLV) if VIEWS == 'all' else [] if VIEWS == 'none' else [v for v in VIEWS.split(',') if v in ALLV]
    sc, cam, hw, kit = stage(False)
    # the frame proof, on the files as written: how far each kit mesh is from the hardware it seats on
    hw_kept = [o for o in hw if o.name not in HIDE]
    hV, hT, base = [], [], 0
    for o in hw_kept:
        V, T = site_mm(o)
        hV.append(V); hT.append(T + base); base += len(V)
    kept_bvh = bvh_of(np.concatenate(hV), np.concatenate(hT))
    proof = {}
    for g, objs in kit.items():
        for o in objs:
            V, T = site_mm(o)
            d = min(kept_bvh.find_nearest(Vector(p))[3] for p in V[::max(1, len(V) // 4000)])
            proof[f'{FILES[g]}: {o.name}'] = {'nearest_hardware_mm': round(float(d), 4), 'bounds_mm': bounds(V)}
    # three direct readings a wrong frame could not pass
    hous = site_mm(next(o for o in kit['board'] if o.name == 'LC receptacle housing'))[0]
    case_ = site_mm(next(o for o in kit['board'] if o.name == 'ITLA case kovar'))[0]
    bez = site_mm(next(o for o in kit['cover'] if o.name == 'Nose bezel nickel'))[0]
    lidV = site_mm(next(o for o in hw if o.name == 'Nano ITLA seam-welded lid'))[0]
    hoodV = site_mm(next(o for o in hw if o.name == 'Satin nickel lifted cover'))[0]
    plateV = old_plate
    readings = {
        'housing_underside_to_old_plate_top_mm': round(float(hous[:, 1].min() - plateV[:, 1].max()), 4),
        'housing_front_to_old_body_front_mm': round(float(hous[:, 0].max() - LCB['x1']), 4),
        'case_top_to_lid_underside_mm': round(float(lidV[:, 1].min() - case_[:, 1].max()), 4),
        'case_sides_to_lid_sides_mm': r3([case_[:, 2].min() - lidV[:, 2].min(), case_[:, 2].max() - lidV[:, 2].max()]),
        'lug_ends_beyond_lid_ends_mm': r3([lidV[:, 0].min() - case_[:, 0].min(), case_[:, 0].max() - lidV[:, 0].max()]),
        'bezel_top_into_hood_roof_mm': round(float(bez[:, 1].max() - HOOD['y1']), 4),
        'bezel_front_behind_hood_end_mm': round(float(hoodV[:, 0].max() - bez[:, 0].max()), 4),
    }
    kj = json.loads((OUT / 'kit.json').read_text(encoding='utf-8'))
    kj['frame_proof'] = {'how': 'the written GLBs imported again beside coherent-hardware.glb; distances in mm in that file\'s frame',
                         'readings': readings, 'meshes': proof}
    (OUT / 'kit.json').write_text(json.dumps(kj, indent=1), encoding='utf-8')
    print('COHERENT_PARTS_FRAME', json.dumps(readings), flush=True)
    far = {k: v['nearest_hardware_mm'] for k, v in proof.items() if v['nearest_hardware_mm'] > 3.0}
    if far:
        print('COHERENT_PARTS_FRAME far from hardware (carried by other kit meshes):', json.dumps(far), flush=True)
    for name in names:
        if PAIRS:
            for o in hw:
                o.hide_render = False
            for objs in kit.values():
                for o in objs:
                    o.hide_render = True
            shoot(sc, cam, f'{name}_before.png', ALLV[name])
        for o in hw:
            o.hide_render = o.name in HIDE
        for objs in kit.values():
            for o in objs:
                o.hide_render = False
        shoot(sc, cam, f'{name}_after.png', ALLV[name])
    if VIEWS == 'all' or 'closed' in VIEWS.split(','):
        sc, cam, hw, kit = stage(True)
        for o in hw:
            g, m = o.name[len('EXPLODE '):].split(' | ', 1)
            o.location.z += CLOSE[g] * 0.001
            o.hide_render = m in HIDE
        for g, objs in kit.items():
            for o in objs:
                o.location.z += CLOSE[g] * 0.001
        shoot(sc, cam, 'closed_nose_after.png', ((XF + 26, 15, -15), (XF - 2, 6.3, 0), 60))
        shoot(sc, cam, 'closed_front_after.png', ((XF + 34, 7.5, 1.5), (XF, 6.3, 0), 70))
        if PAIRS:
            for o in hw:
                o.hide_render = False
            for objs in kit.values():
                for o in objs:
                    o.hide_render = True
            shoot(sc, cam, 'closed_nose_before.png', ((XF + 26, 15, -15), (XF - 2, 6.3, 0), 60))
print('COHERENT_PARTS_DONE', flush=True)
