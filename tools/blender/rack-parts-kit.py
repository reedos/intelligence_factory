"""Real parts for the rack level's remaining stand-ins (project audit of 12/06/2026, level 3; written 12/09/2026).

What: per variant a kit of ADDED pieces in the rack's own coordinates, so Unreal places each GLB at the rack's root
with no offset and no rotation, one GLB per take-apart group the pieces must ride with:
  rack-parts-trays-<variant>.glb   everything on the power shelf fronts (group "trays": it slides 0.55 m to the front)
  rack-parts-frame-<variant>.glb   everything on the busway, the roof couplers and the side cover (group "frame": stays)
  kit-<variant>.json               every piece: what it covers, its group, materials with a suggested look, triangles,
                                   what was measured and what was chosen, the checks' numbers
Variants: rubin (the Vera Rubin rack), gb (the GB200 and GB300 racks: accel=gb300 builds against the GB300 rack and
reports whether the files come out byte for byte the delivered ones), h100 (the DGX H100 rack: only what it shares,
the two tap-off boxes and the side cover; it has no power shelves of this kind and no coolant).
Why: the audit judged every level as 4K film frames, where a part can fill the screen, and found on the rack "power
shelves: a glowing sheet over blank fronts, and the tap-off boxes as plain blocks" and "plain side slabs, dark
cavities, a coolant pipe ending open". The rack is one high-detail model (5.8 M triangles and more) that is not
rebuilt, and the app cannot hide parts of it: nothing existing is changed, moved or hidden. Every piece here sits
over or encloses the stand-in the site drew, and kit.json records that stand-in's bounds.

The pieces:
  1. Power shelf fronts. The site draws each shelf front as a printed face with six perforated sheets, two bars and
     two handles. Over each: the shelf chassis's front edge (lips, end walls, a divider between modules), a hot-swap
     power module in front of each of the site's sheets (a face with a honeycomb grille of real hexagonal holes, a
     fan behind it, vent slots, a round-bar pull handle, a green release lever on a pivot, two green light pipes
     and an amber one, a blank rating plate, screws) and, in the strip the site leaves beside the modules, a shelf
     controller (network jacks with contacts, lights, a captive thumbscrew). Tall cells (Vera Rubin's 3U shelves)
     get a square grille over one fan with the handle below; low cells (GB's 1U shelves) get the grille on the left
     and the handle upright beside it. Representative parts in the manner of Open Rack power shelves and their
     rectifier modules: no maker's drawing was used, no name or print is on them.
     Vera Rubin's top shelf is a special case that is measured, not typed: the site draws it 1.5 U too high
     (rack-site-source.md 3.9), without sheets, and the management switch and its leads stand in front of its upper
     half. The script finds what stands in front of each shelf face and builds only over the part left free: that
     shelf gets half-height modules under the switch. The cure is the site's.
  2. Busway tap-off units. Round each of the site's 200 mm boxes: a sheet-steel enclosure (four walls as one bent
     sheet, a back), a door standing proud of the site's breaker toggles (returns, skin, a seal seen as the seam),
     two hinges with pins, two quarter-turn latches, a rotary disconnect handle on a plate, three phase lamps, a
     blank rating plate, pressed louvres on the door and both side walls, a metering module over the site's side
     latch, a gland plate with four screws and a hexagon locknut round the site's cord grip, and the fixing to the
     busway: a mast round the site's saddle and jaws with a flange, four bolts and a collar under the busway, and two
     clamp arms up the busway's sides, each with a clamp bolt that bears on it. A generic plug-in tap-off unit.
  3. The coolant couplers that end open over the roof. The site's manifold hoses come up through the roof and end in
     a coupler that joins nothing (rack-site-source.md 3.7: the row loop is not in the rack scene), while the heat
     flows start above them. Where they should go: up, to the row's supply and return pipes. On each coupler: the
     mating quick-disconnect half (skirt round the coupler's top, knurled release sleeve, hexagon, crimp ferrule),
     a stainless-braid hose with a gentle offset, a second ferrule, an isolation ball valve with its lever along the
     flow, and the branch into the row pipe. The two row pipes (DN50, domed ends, grooved couplings) run as far as
     the busway does, on four trapeze hangers (strut channel, two rods each to the height the site's own hanger rods
     reach, square washers, nuts, a U-bolt over each pipe). All of this is CHOSEN, not measured, except where it
     starts (the couplers), how long it is (the busway) and how high the rods go: every material of it is named
     "Loop ...", so the placement can leave the whole loop, or only the pipes and hangers, out. Pipes and hoses are
     neutral steel (Reed, 11/14/2026), never blue and red.
  4. The side cover. On the closed side's cover, between its stiffeners: a mid-height seam with rolled edges, two
     vent panels with real slots over a dark back, four more quarter-turn fasteners, a lock, a blank rating plate
     with rivets and an earth stud. A generic lift-off side panel.

Where the numbers come from: positions and sizes of what a piece attaches to are measured at run time from the
grouped high-detail rack (SourceArt/hd/explode-rack-<accel>.glb: the same triangles as compute-rack-<accel>-hd.glb,
split by take-apart group; the triangle totals of the two files are compared). The rack is read once and cached as
arrays under the preview folder (_context/rack-<accel>.npz, tied to the file it came from by path, size and date).
Measured: each shelf's outline, face plane and bezel front, the site's sheets (one module over each), what else stands
in front of a shelf; each tap-off box, which side is its front, how far the site's detail stands out of each face,
the things on its sides, the cord grip and its true radius, the saddle and jaws over it, the busway and anything
else in the mast's way (on the DGX H100 rack a busway hanger crosses the saddle: the mast stops short of it); the
roof couplers, their true radius and the hose under them, the busway's length, the height the hanger rods reach; the
side cover's face, stiffeners, shoulders and fasteners. Typed in: the materials' names the measuring looks for, and
the pieces' own dimensions (SHELF, TAP, LOOP and SIDE below; kit.json repeats them as "chosen").
Take-apart groups are read, not assumed: the shelf pieces go in the file of the group the bezels are in, and each
file's move comes from explode-rack-<accel>.json.

Checks (check=1, the default; any failure ends with exit code 1 and leaves the delivered files as they were):
  - every solid is closed (each edge has exactly two faces) and wound outward; no node carries a transform; each mesh
    object is named exactly as its one material; the files' bounds are the built geometry's (frame and units);
  - the triangle budget (600,000 a variant); round parts have 24 sides to the turn or more, 32 over 15 mm across
    (hexagons by intent are declared);
  - no piece passes through existing geometry by more than 0.3 mm, except the stand-in it is built round (its
    "may_enter" boxes): every pair of crossing triangles is measured, by the lesser of how far each reaches behind
    the other's face;
  - nothing floats: every piece touches (0.3 mm) existing geometry that moves as its file does, or crosses or
    touches the kit piece named as carrying it, which is in the same file;
  - on the way apart, at eight steps, no file's pieces cross a group that moves differently. One known exception is
    recorded, not failed: the site's breaker toggles and panel on the tap-off boxes are in group "top", which lifts
    0.35 m, so taken apart they leave the enclosure built round them (kit.json: "enclosed_stand_in_that_leaves").

Against the site's own rack (12/25/2026): site=<glb> measures the model tools/rack-kit-base.mjs writes from
public/models/compute-rack-<accel>.glb instead of the high-detail one, which is of 11/01/2026 and lacks what the site has
moved since (the side cover, inside the cabinet's own width; Vera Rubin's upper shelves, 1.5 U lower, so all four are
full height). The site's bezels are frames without the perforated sheets, so a shelf is a pair of bars and its module
places are the sheets' as they were measured on the high-detail rack (SITE_PANELS). out_dir is then required.

Frame and units: metres, the SITE frame (x right, y up, z toward the viewer of the rack's front). The GLBs are written
+Y up and hold these numbers. One mesh object per material in each GLB, named exactly as its material. Single-sided
materials, closed solids.

Usage:
blender -b --factory-startup --python-exit-code 1 -P Tools/blender_hd/rack_parts_kit_hd.py -- <rubin|gb|h100> [out_dir]
        [preview_dir] [check=1] [accel=gb200|gb300] [only=shelves,taps,loop,side] [views=<name>,...] [samples=64]
        [device=gpu|cpu] [width=1920] [shot=<name>:<x,y,z>:<x,y,z>:<fov>[:apart]] [site=<glb>]
out_dir: default SourceArt/hd/assets/rack-parts (the folder Unreal imports from). check=0, only= and accel= other
than the variant's own are refused there: give another out_dir. A build is first written as _new-<name> and takes
its final name only when every check has passed; a failed build is kept as _failed-<name> with kit-<variant>.failed.json.
preview_dir: Cycles stills, 1920 wide, of the kit with the whole rack in the rack's own colours (back faces not
drawn, as in the app), each view before and after (<variant>_<view>_before.jpg, _after.jpg): the level's own camera,
the app's own views of the power shelves, the feed and the manifolds (read from Bundle/levels/3-rack-<accel>/
sidecar.json), the shelf groups, a module and the controller close, the shelves taken apart, the tap-off units from
four sides, the loop from behind and wide, a coupler and a valve close, the side cover whole and close. views= picks
some; shot= adds one of your own. Prints RACK_PARTS_MEASURED lines, then RACK_PARTS_DONE, or RACK_PARTS_FAIL lines
and exit code 1."""
import os, sys, math, json, pathlib, struct, hashlib
import bpy
import numpy as np
from mathutils import Vector, Matrix, geometry
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
pos = [a for a in args if '=' not in a]
OPTS = dict(a.split('=', 1) for a in args if '=' in a)
ROOT = pathlib.Path(__file__).resolve().parents[2]
VARIANT = pos[0] if pos else 'rubin'
TAGP = 'RACK_PARTS'


def refuse(why):
    """A wrong argument, or something the kit cannot be measured from: nothing is written."""
    print(f'{TAGP}_FAIL ' + why)
    raise SystemExit(1)


KNOWN = {'accel', 'check', 'views', 'samples', 'device', 'shot', 'only', 'width', 'site'}
if VARIANT not in ('rubin', 'gb', 'h100'):
    refuse('variant must be rubin, gb or h100')
if len(pos) > 3 or set(OPTS) - KNOWN:
    refuse(f'arguments not understood: {pos[3:] + sorted(set(OPTS) - KNOWN)}')
DEFAULT_ACCEL = {'gb': 'gb200', 'rubin': 'rubin', 'h100': 'h100'}[VARIANT]
ACCEL = OPTS.get('accel', DEFAULT_ACCEL)
if ACCEL not in {'gb': {'gb200', 'gb300'}, 'rubin': {'rubin'}, 'h100': {'h100'}}[VARIANT]:
    refuse('accel must be gb200 or gb300 for gb, rubin for rubin, h100 for h100')
DEFAULT_OUT = (ROOT / 'SourceArt/hd/assets/rack-parts').resolve()
OUT = pathlib.Path(pos[1]).resolve() if len(pos) > 1 else DEFAULT_OUT
PREVIEW = pathlib.Path(pos[2]).resolve() if len(pos) > 2 else None
SCRATCH = (PREVIEW or (OUT if 'site' in OPTS else (ROOT / 'Renders/checks/parts_1209/L3_rack').resolve())) / '_context'
CHECK = OPTS.get('check', '1') == '1'
ONLY = [w for w in OPTS.get('only', '').split(',') if w]          # build only these part families (for looking; not deliverable)
SAMPLES = int(OPTS.get('samples', '64'))
DEVICE = OPTS.get('device', 'gpu')
WIDTH = int(OPTS.get('width', '1920'))
if (not CHECK or ONLY or ACCEL != DEFAULT_ACCEL) and OUT == DEFAULT_OUT:
    refuse('check=0, only= and accel= other than the variant\'s own may not write into the delivered folder: give another out_dir')
EXPLODE_GLB = (ROOT / f'SourceArt/hd/explode-rack-{ACCEL}.glb').resolve()
if 'site' in OPTS:
    if OUT == DEFAULT_OUT:
        refuse('site= (the rack of the website) needs an out_dir')
    EXPLODE_GLB = pathlib.Path(OPTS['site']).resolve()
EXPLODE_JSON = EXPLODE_GLB.with_suffix('.json')
HD_GLB = (ROOT / f'SourceArt/hd/compute-rack-{ACCEL}-hd.glb').resolve()
TAG = VARIANT if ACCEL == DEFAULT_ACCEL else f'{VARIANT}-{ACCEL}'
BUDGET = 600000
TOL = 0.0003                    # 0.3 mm: touching, and the deepest a piece may sink into existing geometry
rad, sin, cos, pi, sqrt, atan2 = math.radians, math.sin, math.cos, math.pi, math.sqrt, math.atan2
FAIL, NOTES = [], []

# ---------------------------------------------------------------------------------------------------------------------
# materials: name -> (base colour, linear RGB; metallic; roughness; finish word; emissive colour or None; what it is)
# Nothing pale: the level's even light clips pale metal to white (audit of 12/06/2026, fault 6).
# ---------------------------------------------------------------------------------------------------------------------
M_FACE, M_GRILLE, M_CAVITY, M_FAN, M_ZINC, M_HANDLE, M_LATCH, M_SCREW, M_LEDG, M_LEDA, M_LENS, M_PORT, M_GOLD, M_LABEL = (
    'Parts PSU face', 'Parts PSU grille', 'Parts PSU cavity', 'Parts PSU fan', 'Parts shelf zinc', 'Parts handle steel',
    'Parts latch green', 'Parts screw zinc', 'Parts LED green', 'Parts LED amber', 'Parts lamp bezel', 'Parts port black',
    'Parts contact gold', 'Parts label plate')
M_ENC, M_ENCD, M_GASKET, M_KNOB, M_LAMP, M_GLAND, M_CLAMP = (
    'Parts enclosure coat', 'Parts enclosure door', 'Parts gasket rubber', 'Parts handle black', 'Parts lamp white',
    'Parts gland nickel', 'Parts clamp steel')
M_QD, M_QDS, M_BRAID, M_FERR, M_PIPE, M_VALVE, M_LEVER, M_STRUT, M_ROD = (
    'Loop coupler steel', 'Loop coupler sleeve', 'Loop hose braid', 'Loop ferrule steel', 'Loop pipe steel',
    'Loop valve body', 'Loop valve lever', 'Loop strut zinc', 'Loop hanger rod')
M_SKIN, M_SKINV, M_SKINF = 'Parts panel coat', 'Parts panel vent', 'Parts panel fastener'
MATERIALS = {
    M_FACE: ((0.060, 0.064, 0.070), 0.0, 0.52, 'Grain', None, 'power module face: dark grey powder coat on sheet steel'),
    M_GRILLE: ((0.022, 0.023, 0.026), 0.6, 0.48, 'none', None, 'punched honeycomb grille, black oxide'),
    M_CAVITY: ((0.004, 0.004, 0.005), 0.0, 0.90, 'none', None, 'the dark inside of a module behind its grille and slots'),
    M_FAN: ((0.016, 0.016, 0.018), 0.0, 0.42, 'none', None, 'fan frame, hub and blades, black polymer'),
    M_ZINC: ((0.27, 0.28, 0.29), 0.9, 0.46, 'Blast', None, 'shelf cage edges and dividers: zinc-plated sheet steel, dull'),
    M_HANDLE: ((0.36, 0.37, 0.38), 1.0, 0.34, 'Brushed', None, 'pull handles: stainless round bar'),
    M_LATCH: ((0.020, 0.200, 0.095), 0.0, 0.50, 'Grain', None, 'release levers and touch points: green polymer'),
    M_SCREW: ((0.33, 0.34, 0.35), 1.0, 0.38, 'Machined', None, 'screw heads, rivets, hinge pins: zinc-plated steel'),
    M_LEDG: ((0.05, 0.60, 0.12), 0.0, 0.35, 'none', (0.10, 1.0, 0.22), 'status light pipe, lit green'),
    M_LEDA: ((0.20, 0.11, 0.02), 0.0, 0.35, 'none', None, 'fault light pipe, amber, not lit'),
    M_LENS: ((0.030, 0.031, 0.034), 0.3, 0.40, 'none', None, 'bezel rings round light pipes and lamps'),
    M_PORT: ((0.012, 0.012, 0.014), 0.0, 0.60, 'none', None, 'the inside of a network jack'),
    M_GOLD: ((0.75, 0.53, 0.19), 1.0, 0.30, 'none', None, 'jack contacts'),
    M_LABEL: ((0.30, 0.31, 0.32), 0.8, 0.42, 'Brushed', None, 'blank rating plates: brushed aluminium, no print'),
    M_ENC: ((0.150, 0.168, 0.190), 0.2, 0.55, 'Grain', None, 'tap-off enclosure body: powder-coated steel, the rack feed\'s own blue-grey'),
    M_ENCD: ((0.190, 0.208, 0.232), 0.2, 0.52, 'Grain', None, 'tap-off door: the same coat, one step lighter'),
    M_GASKET: ((0.012, 0.012, 0.013), 0.0, 0.88, 'none', None, 'door seals, the collar under the busway, feet'),
    M_KNOB: ((0.020, 0.020, 0.022), 0.0, 0.45, 'Grain', None, 'disconnect handle and latch knobs: black polymer'),
    M_LAMP: ((0.55, 0.56, 0.52), 0.0, 0.30, 'none', (1.0, 0.92, 0.72), 'phase lamps, lit warm white'),
    M_GLAND: ((0.50, 0.48, 0.44), 1.0, 0.32, 'Machined', None, 'gland plate ring and locknut: nickel-plated brass'),
    M_CLAMP: ((0.30, 0.31, 0.32), 1.0, 0.44, 'Blast', None, 'busway clamp arms, mast flange: zinc-plated steel'),
    M_QD: ((0.42, 0.43, 0.44), 1.0, 0.36, 'Machined', None, 'quick-disconnect coupler bodies: stainless'),
    M_QDS: ((0.20, 0.21, 0.22), 1.0, 0.50, 'Machined', None, 'coupler release sleeves: knurled, darker'),
    M_BRAID: ((0.34, 0.35, 0.36), 1.0, 0.48, 'Brushed', None, 'coolant drop hoses: stainless braid (neutral steel, Reed\'s rule of 11/14/2026)'),
    M_FERR: ((0.40, 0.41, 0.42), 1.0, 0.34, 'Machined', None, 'crimp ferrules and hose ends'),
    M_PIPE: ((0.36, 0.37, 0.38), 1.0, 0.42, 'Brushed', None, 'overhead supply and return pipes: stainless (neutral steel)'),
    M_VALVE: ((0.38, 0.38, 0.39), 1.0, 0.40, 'Blast', None, 'isolation valve bodies and pipe couplings: cast stainless'),
    M_LEVER: ((0.030, 0.031, 0.034), 0.0, 0.55, 'Grain', None, 'valve lever grips: dark sleeve'),
    M_STRUT: ((0.29, 0.30, 0.31), 0.9, 0.48, 'Blast', None, 'pipe hangers: strut channel and clamps, zinc'),
    M_ROD: ((0.26, 0.27, 0.28), 1.0, 0.46, 'none', None, 'hanger rods'),
    M_SKIN: ((0.105, 0.130, 0.160), 0.3, 0.50, 'Grain', None, 'side panel dress: the cabinet\'s blue-grey coat'),
    M_SKINV: ((0.010, 0.011, 0.013), 0.0, 0.85, 'none', None, 'the dark behind the side panel\'s vent slots'),
    M_SKINF: ((0.33, 0.34, 0.35), 1.0, 0.36, 'Machined', None, 'side panel fasteners and lift handles'),
}


def r5(v):
    return round(float(v), 5)


def r5v(p):
    return [r5(c) for c in p]


def glb_json(path):
    with open(path, 'rb') as f:
        head = f.read(20)
        return json.loads(f.read(struct.unpack_from('<I', head, 12)[0]))


def glb_triangles(path):
    js = glb_json(path)
    n = 0
    for m in js['meshes']:
        for p in m['primitives']:
            n += js['accessors'][p['indices'] if 'indices' in p else p['attributes']['POSITION']]['count'] // 3
    return n


# ---------------------------------------------------------------------------------------------------------------------
# the existing rack: the grouped high-detail model as arrays in the site frame, cached under the preview folder
# ---------------------------------------------------------------------------------------------------------------------
CACHE = SCRATCH / f'rack-{ACCEL}.npz'
CACHE_SRC = CACHE.with_suffix('.json')


def load_rack():
    """{V, T, TM, TG, mats, grps, look}: vertices (site frame), triangles, per triangle its material and take-apart
    group, the names, and each material's base colour, metallic and roughness (for the stills). The cache is tied to
    the file it was read from (path, size, date)."""
    if not EXPLODE_GLB.exists():
        refuse(f'the grouped rack {EXPLODE_GLB.as_posix()} is missing: the kit is measured from it')
    st = EXPLODE_GLB.stat()
    src_id = {'explode': EXPLODE_GLB.as_posix(), 'bytes': st.st_size, 'mtime_ns': st.st_mtime_ns, 'version': 2}
    if CACHE.exists() and CACHE_SRC.exists():
        try:
            if json.loads(CACHE_SRC.read_text(encoding='utf-8')) == src_id:
                z = np.load(CACHE, allow_pickle=False)
                return {k: z[k] for k in z.files}
        except (ValueError, OSError):
            pass
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(EXPLODE_GLB))
    V, T, TM, TG, mats, grps = [], [], [], [], [], []
    base = 0
    for o in sorted([o for o in bpy.data.objects if o.type == 'MESH'], key=lambda o: o.name):
        head, _, mat = o.name.partition(' | ')
        grp = head.split()[-1]
        mname = o.data.materials[0].name if o.data.materials and o.data.materials[0] else mat
        me = o.data
        co = np.empty(len(me.vertices) * 3, dtype=np.float64)
        me.vertices.foreach_get('co', co)
        M = np.array(o.matrix_world)
        w = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        me.calc_loop_triangles()
        t = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
        me.loop_triangles.foreach_get('vertices', t)
        if mname not in mats:
            mats.append(mname)
        if grp not in grps:
            grps.append(grp)
        V.append(np.stack([w[:, 0], w[:, 2], -w[:, 1]], axis=1).astype(np.float32))      # Blender (x, y, z) is site (x, z, -y)
        T.append((t.reshape(-1, 3) + base).astype(np.int32))
        TM.append(np.full(len(t) // 3, mats.index(mname), dtype=np.int16))
        TG.append(np.full(len(t) // 3, grps.index(grp), dtype=np.int8))
        base += len(co) // 3
    look = {}
    for m in glb_json(EXPLODE_GLB)['materials']:
        p = m.get('pbrMetallicRoughness', {})
        c = list(p.get('baseColorFactor', [1, 1, 1, 1])[:3])
        if 'baseColorTexture' in p:
            c = [0.12, 0.13, 0.15]                           # a printed face: mid grey in the stills
        look[m['name']] = c + [p.get('metallicFactor', 1.0), p.get('roughnessFactor', 1.0)]
    d = dict(V=np.concatenate(V), T=np.concatenate(T), TM=np.concatenate(TM), TG=np.concatenate(TG), mats=np.array(mats),
             grps=np.array(grps), look=np.array([look.get(m, [0.2, 0.2, 0.2, 0, 0.6]) for m in mats], dtype=np.float32))
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(CACHE, **d)
    CACHE_SRC.write_text(json.dumps(src_id, indent=1), encoding='utf-8')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return d


RACK = load_rack()
bpy.ops.wm.read_factory_settings(use_empty=True)
RV, RT, RTM, RTG = RACK['V'].astype(np.float64), RACK['T'], RACK['TM'], RACK['TG']
RMATS, RGRPS = [str(m) for m in RACK['mats']], [str(g) for g in RACK['grps']]
RP = RV[RT]
RLO, RHI = RP.min(axis=1), RP.max(axis=1)
if not EXPLODE_JSON.exists():
    refuse(f'{EXPLODE_JSON.as_posix()} is missing: the take-apart moves are read from it')
MOVES = {'frame': (0.0, 0.0, 0.0)}
MOVES.update({k: tuple(float(c) for c in v) for k, v in json.loads(EXPLODE_JSON.read_text())['moves_m'].items()})
SOURCE = {'accel': ACCEL, 'explode': EXPLODE_GLB.as_posix(), 'explode_triangles': int(len(RT))}
if HD_GLB.exists() and 'site' not in OPTS:
    SOURCE['hd_triangles'] = glb_triangles(HD_GLB)
    if SOURCE['hd_triangles'] != len(RT):
        FAIL.append(f'the grouped rack holds {len(RT)} triangles and the high-detail rack {SOURCE["hd_triangles"]}: it is not the grouping of this model')


def mat_ids(*words):
    """Indices of the rack's materials whose name holds any of the words."""
    return [i for i, m in enumerate(RMATS) if any(w in m for w in words)]


def tri_sel(lo=None, hi=None, mats=None, groups=None, inside=False):
    """A mask over the rack's triangles: bounds reaching into a box (or wholly inside it), of the given materials
    (name words) and take-apart groups."""
    m = np.ones(len(RT), dtype=bool)
    if lo is not None:
        lo, hi = np.array(lo, dtype=np.float64), np.array(hi, dtype=np.float64)
        m &= ((RLO >= lo).all(axis=1) & (RHI <= hi).all(axis=1)) if inside else ((RHI >= lo).all(axis=1) & (RLO <= hi).all(axis=1))
    if mats is not None:
        m &= np.isin(RTM, mat_ids(*mats))
    if groups is not None:
        m &= np.isin(RTG, [RGRPS.index(g) for g in groups if g in RGRPS])
    return m


def bounds(mask):
    """(lo, hi) of the selected triangles, or None."""
    if not mask.any():
        return None
    return RLO[mask].min(axis=0), RHI[mask].max(axis=0)


def islands(mask, snap=4):
    """Connected pieces of the selected triangles (joined where corners coincide to 0.1 mm): [(lo, hi, triangle
    indices)], lowest first."""
    idx = np.nonzero(mask)[0]
    if not len(idx):
        return []
    t = RT[idx]
    used, inv = np.unique(t, return_inverse=True)
    key, vid = np.unique(np.round(RV[used], snap), axis=0, return_inverse=True)
    tt = vid.reshape(-1)[inv.reshape(-1, 3)]
    e = np.concatenate([tt[:, [0, 1]], tt[:, [1, 2]]])
    lab = np.arange(len(key))
    while True:
        mn = np.minimum(lab[e[:, 0]], lab[e[:, 1]])
        new = lab.copy()
        np.minimum.at(new, e[:, 0], mn)
        np.minimum.at(new, e[:, 1], mn)
        for _ in range(4):
            new = new[new]
        if (new == lab).all():
            break
        lab = new
    tl = lab[tt[:, 0]]
    out = []
    for c in np.unique(tl):
        ids = idx[tl == c]
        out.append((RLO[ids].min(axis=0), RHI[ids].max(axis=0), ids))
    return sorted(out, key=lambda q: (round(float(q[0][1]), 3), round(float(q[0][0]), 3), round(float(q[0][2]), 3)))


def runs(values, gap, lo=None, hi=None):
    """Occupied stretches of a set of numbers: [(first, last)] where neighbours lie closer than gap."""
    v = np.sort(np.asarray(values, dtype=np.float64))
    if lo is not None:
        v = v[(v >= lo) & (v <= hi)]
    if not len(v):
        return []
    cuts = np.nonzero(np.diff(v) > gap)[0]
    starts = np.concatenate([[0], cuts + 1])
    ends = np.concatenate([cuts, [len(v) - 1]])
    return [(float(v[a]), float(v[b])) for a, b in zip(starts, ends)]


def radius_about(mask, cx, cz):
    """The largest distance of the selected triangles' corners from the vertical line through (cx, cz)."""
    P = RP[mask]
    return float(np.sqrt((P[:, :, 0] - cx) ** 2 + (P[:, :, 2] - cz) ** 2).max())


def group_of(mask):
    return sorted({RGRPS[g] for g in np.unique(RTG[mask])})


def moves_like(g, ref):
    return tuple(MOVES.get(g, (0, 0, 0))) == tuple(MOVES.get(ref, (0, 0, 0)))


# ---------------------------------------------------------------------------------------------------------------------
# geometry store. A piece is a named part of the kit (one power module, one tap-off unit); it holds closed solids,
# each of one material, with corners welded inside the solid only. Windings are set when the meshes are made.
# ---------------------------------------------------------------------------------------------------------------------
PIECES = {}                     # name -> {'file', 'what', 'covers', 'seat', 'may_enter', 'measured', 'chosen', 'solids'}
_cur = [None]
ROUNDS = []                     # every round feature: (piece, what, radius, sides to the full turn)


def piece(name, file, what, covers=(), seat='existing', may_enter=(), measured=None, chosen=None, layers=None, riders=None):
    """Start a piece. file: the take-apart group whose GLB it goes in. covers: the stand-ins it sits over or encloses
    [{'what', 'lo', 'hi'}]. seat: 'existing' (must touch existing geometry that moves as it does) or the name of the
    kit piece that carries it. may_enter: boxes [(lo, hi)] of existing geometry it is built round by design."""
    PIECES[name] = {'file': file, 'what': what, 'covers': list(covers), 'seat': seat, 'may_enter': [(tuple(a), tuple(b)) for a, b in may_enter],
                    'measured': measured or {}, 'chosen': chosen or {}, 'solids': [], 'layers': layers, 'riders': riders}
    _cur[0] = name
    return PIECES[name]


def rnd(what, r, n):
    ROUNDS.append((_cur[0], what, r5(r), int(n)))


def emit(mat, pts, faces):
    """One closed solid: points (site frame) and faces (index tuples). Corners closer than 0.1 um are one corner."""
    key, V, remap = {}, [], []
    for p in pts:
        k = (round(p[0] * 1e7), round(p[1] * 1e7), round(p[2] * 1e7))
        if k not in key:
            key[k] = len(V)
            V.append((float(p[0]), float(p[1]), float(p[2])))
        remap.append(key[k])
    F, edges = [], {}
    for f in faces:
        g = [remap[i] for i in f]
        g = [g[i] for i in range(len(g)) if g[i] != g[i - 1]]
        if len(set(g)) < 3:
            continue
        F.append(tuple(g))
        for i in range(len(g)):
            a, b = g[i - 1], g[i]
            edges[(min(a, b), max(a, b))] = edges.get((min(a, b), max(a, b)), 0) + 1
    bad = [k for k, c in edges.items() if c != 2]
    if bad:
        FAIL.append(f'{_cur[0]}: a {mat} solid is not closed ({len(bad)} edges without exactly two faces; the first from '
                    f'{[round(c * 1000, 3) for c in V[bad[0][0]]]} to {[round(c * 1000, 3) for c in V[bad[0][1]]]} mm has {edges[bad[0]]})')
    PIECES[_cur[0]]['solids'].append((mat, V, F))


class Frame:
    """A local frame: point (a, b, c) is o + a u + b v + c w, with w = u x v."""

    def __init__(self, o, u=(1, 0, 0), v=(0, 1, 0)):
        self.o, self.u, self.v = Vector(o), Vector(u).normalized(), Vector(v).normalized()
        self.w = self.u.cross(self.v).normalized()

    def p(self, a, b, c=0.0):
        return self.o + self.u * a + self.v * b + self.w * c

    def at(self, a, b, c=0.0):
        return Frame(self.p(a, b, c), self.u, self.v)

    def turned(self, deg):
        """The same origin and w, with u and v turned about w."""
        t = rad(deg)
        return Frame(self.o, self.u * cos(t) + self.v * sin(t), self.v * cos(t) - self.u * sin(t))


def FX(o):
    """A frame looking along +z (u = x, v = y)."""
    return Frame(o, (1, 0, 0), (0, 1, 0))


def FY(o):
    """A frame looking along +y (u = z, v = x): a plan view from above."""
    return Frame(o, (0, 0, 1), (1, 0, 0))


def FYD(o):
    """A frame looking along -y (u = x, v = z): seen from below."""
    return Frame(o, (1, 0, 0), (0, 0, 1))


def area2(poly):
    return sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))


def ccw(poly):
    return list(poly) if area2(poly) > 0 else list(poly)[::-1]


def inset(poly, d):
    """The outline moved inward by d (mitred corners); d < 0 moves it outward."""
    n = len(poly)
    sg = 1.0 if area2(poly) > 0 else -1.0
    out = []
    for i in range(n):
        p0, p1, p2 = poly[i - 1], poly[i], poly[(i + 1) % n]
        e1, e2 = (p1[0] - p0[0], p1[1] - p0[1]), (p2[0] - p1[0], p2[1] - p1[1])
        l1, l2 = math.hypot(*e1), math.hypot(*e2)
        n1, n2 = (-e1[1] / l1 * sg, e1[0] / l1 * sg), (-e2[1] / l2 * sg, e2[0] / l2 * sg)
        k = d / max(1.0 + n1[0] * n2[0] + n1[1] * n2[1], 0.25)
        out.append((p1[0] + (n1[0] + n2[0]) * k, p1[1] + (n1[1] + n2[1]) * k))
    return out


def rrect(a0, a1, b0, b1, r=0.0, n=None):
    """A rectangle with round corners, counter-clockwise (six steps to the corner, eight over 15 mm across)."""
    r = max(0.0, min(r, (a1 - a0) / 2 - 1e-5, (b1 - b0) / 2 - 1e-5))
    if r <= 0:
        return [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]
    n = n or (6 if r <= 0.0075 else 8)
    rnd('rounded corner', r, 4 * n)
    out = []
    for oa, ob, t0 in ((a0 + r, b0 + r, 180), (a1 - r, b0 + r, 270), (a1 - r, b1 - r, 0), (a0 + r, b1 - r, 90)):
        for k in range(n + 1):
            t = rad(t0 + 90.0 * k / n)
            out.append((oa + r * cos(t), ob + r * sin(t)))
    return out


def circle(ca, cb, r, n=None, phase=0.0):
    n = n or (24 if r <= 0.0075 else 32 if r <= 0.03 else 48)
    rnd('circle', r, n)
    return [(ca + r * cos(2 * pi * k / n + phase), cb + r * sin(2 * pi * k / n + phase)) for k in range(n)]


def stadium(a0, a1, b0, b1, n=None):
    """A slot with round ends (the shorter side is the diameter), counter-clockwise: two half circles of n steps."""
    out = []
    n = n or (12 if min(a1 - a0, b1 - b0) <= 0.015 else 16)
    if a1 - a0 >= b1 - b0:
        r, cb = (b1 - b0) / 2, (b0 + b1) / 2
        rnd('slot end', r, 2 * n)
        for ca, t0 in ((a1 - r, -90), (a0 + r, 90)):
            out += [(ca + r * cos(rad(t0 + 180.0 * k / n)), cb + r * sin(rad(t0 + 180.0 * k / n))) for k in range(n + 1)]
    else:
        r, ca = (a1 - a0) / 2, (a0 + a1) / 2
        rnd('slot end', r, 2 * n)
        for cb, t0 in ((b1 - r, 0), (b0 + r, 180)):
            out += [(ca + r * cos(rad(t0 + 180.0 * k / n)), cb + r * sin(rad(t0 + 180.0 * k / n))) for k in range(n + 1)]
    return out


def _tess(loops):
    """Triangles (index triples into the loops laid end to end) of an outline with holes, all counter-clockwise."""
    flat = [p for L in loops for p in L]
    tris = geometry.tessellate_polygon([[Vector((p[0], p[1], 0.0)) for p in L] for L in loops])
    out = []
    for a, b, c in tris:
        ar = (flat[b][0] - flat[a][0]) * (flat[c][1] - flat[a][1]) - (flat[c][0] - flat[a][0]) * (flat[b][1] - flat[a][1])
        out.append((a, b, c) if ar >= 0 else (a, c, b))     # a sliver keeps its place: dropping it would open the cap
    return out


def plate(mat, F, outline, c0, c1, holes=(), bev=0.0, bev0=0.0):
    """An outline (a, b) with holes, pulled along the frame's w from c0 (back) to c1 (front). bev chamfers the
    outline's front edge, bev0 its back edge; holes run straight through."""
    outline = ccw([(float(a), float(b)) for a, b in outline])
    holes = [ccw([(float(a), float(b)) for a, b in h]) for h in holes]
    rings = []                                              # (c, outline) from back to front
    if bev0 > 0:
        rings += [(c0, inset(outline, bev0)), (c0 + bev0, outline)]
    else:
        rings.append((c0, outline))
    if bev > 0:
        rings += [(c1 - bev, outline), (c1, inset(outline, bev))]
    else:
        rings.append((c1, outline))
    pts, faces = [], []
    n = len(outline)
    bases = []
    for c, L in rings:
        bases.append(len(pts))
        pts += [F.p(a, b, c) for a, b in L]
    for s in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((bases[s] + i, bases[s] + j, bases[s + 1] + j, bases[s + 1] + i))
    hb = []
    for h in holes:
        b0 = len(pts)
        pts += [F.p(a, b, c0) for a, b in h]
        b1 = len(pts)
        pts += [F.p(a, b, c1) for a, b in h]
        hb.append((b0, b1))
        m = len(h)
        for i in range(m):
            j = (i + 1) % m
            faces.append((b0 + j, b0 + i, b1 + i, b1 + j))
    for end, (c, L) in ((0, rings[0]), (1, rings[-1])):
        idx = list(range(bases[0 if end == 0 else -1], bases[0 if end == 0 else -1] + n))
        for h, (b0, b1) in zip(holes, hb):
            idx += list(range(b0 if end == 0 else b1, (b0 if end == 0 else b1) + len(h)))
        if not holes and n <= 4:
            faces.append(tuple(idx) if end else tuple(idx[::-1]))
            continue
        for a, b, c_ in _tess([L] + holes):
            faces.append((idx[a], idx[b], idx[c_]) if end else (idx[a], idx[c_], idx[b]))
    emit(mat, pts, faces)


def box(mat, F, a0, a1, b0, b1, c0, c1, bev=0.0004):
    """A box in the frame with every edge chamfered by bev."""
    a0, a1, b0, b1, c0, c1 = min(a0, a1), max(a0, a1), min(b0, b1), max(b0, b1), min(c0, c1), max(c0, c1)
    bev = max(0.0, min(bev, (a1 - a0) * 0.3, (b1 - b0) * 0.3, (c1 - c0) * 0.3))
    if bev <= 0:
        pts = [F.p(a, b, c) for c in (c0, c1) for b in (b0, b1) for a in (a0, a1)]
        emit(mat, pts, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)])
        return
    lim = ((a0, a1), (b0, b1), (c0, c1))
    pts, vid = [], {}
    for sa in (0, 1):
        for sb in (0, 1):
            for sc in (0, 1):
                s = (sa, sb, sc)
                for ax in range(3):                         # the corner's point on the face across axis ax
                    q = [lim[k][s[k]] if k == ax else lim[k][s[k]] + (bev if s[k] == 0 else -bev) for k in range(3)]
                    vid[(s, ax)] = len(pts)
                    pts.append(F.p(*q))
    faces = []
    for ax in range(3):
        o1, o2 = [k for k in range(3) if k != ax]
        for sv in (0, 1):
            q = []
            for s1, s2 in ((0, 0), (1, 0), (1, 1), (0, 1)):
                s = [0, 0, 0]
                s[ax], s[o1], s[o2] = sv, s1, s2
                q.append(vid[(tuple(s), ax)])
            faces.append(tuple(q))
    for ax in range(3):                                      # the chamfer along each edge that runs along axis ax
        o1, o2 = [k for k in range(3) if k != ax]
        for s1 in (0, 1):
            for s2 in (0, 1):
                sA, sB = [0, 0, 0], [0, 0, 0]
                sA[ax], sA[o1], sA[o2] = 0, s1, s2
                sB[ax], sB[o1], sB[o2] = 1, s1, s2
                faces.append((vid[(tuple(sA), o1)], vid[(tuple(sB), o1)], vid[(tuple(sB), o2)], vid[(tuple(sA), o2)]))
    for sa in (0, 1):
        for sb in (0, 1):
            for sc in (0, 1):
                s = (sa, sb, sc)
                faces.append((vid[(s, 0)], vid[(s, 1)], vid[(s, 2)]))
    emit(mat, pts, faces)


def sides_for(r):
    return 24 if r <= 0.0075 else 32 if r <= 0.03 else 48


def lathe(mat, p0, d, prof, n=None, ring=False, poly=False, flutes=None, ref=None):
    """A turned solid about the line from p0 along d: prof is (distance along d, radius[, fluted]) points; a radius of
    0 closes the end on a point; ring=True joins the last loop to the first (a hollow ring); poly=True says the n
    sides are meant (a hexagon); flutes=(every, wide, deep) cuts grooves into loops marked fluted."""
    n = n or sides_for(max(q[1] for q in prof))
    if not poly:
        rnd(f'turned, {mat}', max(q[1] for q in prof), n)
    d = Vector(d).normalized()
    refv = Vector(ref) if ref is not None else (Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0)))
    u = refv.cross(d).normalized()
    v = d.cross(u)
    p0 = Vector(p0)
    pts, loops = [], []
    for q in prof:
        s, r = q[0], q[1]
        c = p0 + d * s
        if r <= 1e-9:
            loops.append([len(pts)] * n)
            pts.append(c)
            continue
        L = []
        for k in range(n):
            rr = r - flutes[2] if (len(q) > 2 and q[2] and flutes and k % flutes[0] < flutes[1]) else r
            a = 2 * pi * k / n
            L.append(len(pts))
            pts.append(c + u * (rr * cos(a)) + v * (rr * sin(a)))
        loops.append(L)
    faces = []
    m = len(loops)
    for s in range(m if ring else m - 1):
        A, B = loops[s], loops[(s + 1) % m]
        for i in range(n):
            j = (i + 1) % n
            faces.append((A[i], A[j], B[j], B[i]))
    if not ring:
        for L, flip in ((loops[0], True), (loops[-1], False)):
            if len(set(L)) > 2:
                faces.append(tuple(L[::-1]) if flip else tuple(L))
    emit(mat, pts, faces)


def tube(mat, path, r, n=None, r_end=None):
    """A round bar or hose along a path of points (corners are mitred: give arcs as many short steps), flat ends."""
    n = n or sides_for(r)
    rnd(f'tube, {mat}', r, n)
    P = [Vector(p) for p in path]
    P = [P[0]] + [P[i] for i in range(1, len(P)) if (P[i] - P[i - 1]).length > 1e-7]
    t0 = (P[1] - P[0]).normalized()
    refv = Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0))
    u = refv.cross(t0).normalized()
    pts, loops = [], []
    for i, p in enumerate(P):
        tin = (p - P[i - 1]).normalized() if i > 0 else (P[1] - P[0]).normalized()
        tout = (P[i + 1] - p).normalized() if i < len(P) - 1 else tin
        if i > 0:                                            # carry u along without twist
            axis = tprev.cross(tin)
            if axis.length > 1e-9:
                u = Matrix.Rotation(tprev.angle(tin), 3, axis.normalized()) @ u
        tprev = tin
        tm = (tin + tout).normalized()
        e1, e2 = u, tin.cross(u)
        L = []
        for j in range(n):
            a = 2 * pi * j / n
            off = e1 * cos(a) + e2 * sin(a)
            q = off - tin * (off.dot(tm) / max(tin.dot(tm), 0.3))      # the round section, carried along tin onto the mitre plane
            L.append(len(pts))
            pts.append(p + q * (r if r_end is None else r + (r_end - r) * i / (len(P) - 1)))
        loops.append(L)
    faces = []
    for s in range(len(loops) - 1):
        A, B = loops[s], loops[s + 1]
        for i in range(n):
            j = (i + 1) % n
            faces.append((A[i], A[j], B[j], B[i]))
    faces.append(tuple(loops[0][::-1]))
    faces.append(tuple(loops[-1]))
    emit(mat, pts, faces)


def arc(c, a_dir, b_dir, r, deg0, deg1, steps):
    """Points on an arc about c in the plane of a_dir and b_dir."""
    a_dir, b_dir = Vector(a_dir).normalized(), Vector(b_dir).normalized()
    return [Vector(c) + a_dir * (r * cos(rad(deg0 + (deg1 - deg0) * k / steps))) + b_dir * (r * sin(rad(deg0 + (deg1 - deg0) * k / steps))) for k in range(steps + 1)]


def solid2d(mat, F, P2, tris, c0, c1):
    """A flat region given as triangles over points (a, b), pulled from c0 to c1: caps and a wall along every open edge."""
    key, V2, remap = {}, [], []
    for p in P2:
        k = (round(p[0] * 1e7), round(p[1] * 1e7))
        if k not in key:
            key[k] = len(V2)
            V2.append(p)
        remap.append(key[k])
    T2 = []
    for a, b, c in tris:
        a, b, c = remap[a], remap[b], remap[c]
        if len({a, b, c}) < 3:
            continue
        ar = (V2[b][0] - V2[a][0]) * (V2[c][1] - V2[a][1]) - (V2[c][0] - V2[a][0]) * (V2[b][1] - V2[a][1])
        if abs(ar) < 1e-16:
            continue
        T2.append((a, b, c) if ar > 0 else (a, c, b))
    n = len(V2)
    pts = [F.p(a, b, c0) for a, b in V2] + [F.p(a, b, c1) for a, b in V2]
    faces = [(a + n, b + n, c + n) for a, b, c in T2] + [(a, c, b) for a, b, c in T2]
    dire = set()
    for a, b, c in T2:
        dire.update(((a, b), (b, c), (c, a)))
    for a, b in dire:
        if (b, a) not in dire:
            faces.append((a, b, b + n, a + n))
    emit(mat, pts, faces)


def honeycomb(mat, F, ca, cb, w, h, c0, c1, pitch=0.0050, af=0.0040):
    """A punched honeycomb sheet centred on (ca, cb), covering at least w by h: hexagonal holes af across the flats on
    a staggered pitch, real holes through a sheet from c0 to c1. The sheet is the union of the holes' own hexagonal
    cells, so its rim is toothed: it is meant to lie behind a frame that covers the rim."""
    rp = pitch * sqrt(3) / 2
    ncol, nrow = int(math.ceil(w / pitch)) + 1, int(math.ceil(h / rp)) + 1
    a0, b0 = ca - (ncol - 0.5) * pitch / 2, cb - (nrow - 1) * rp / 2
    Rc, R = pitch / sqrt(3), af / sqrt(3)
    P2, tris = [], []
    for j in range(nrow):
        for i in range(ncol):
            cx, cy = a0 + (i + 0.5 * (j % 2)) * pitch, b0 + j * rp
            b = len(P2)
            P2 += [(cx + Rc * cos(rad(90 + 60 * k)), cy + Rc * sin(rad(90 + 60 * k))) for k in range(6)]
            P2 += [(cx + R * cos(rad(90 + 60 * k)), cy + R * sin(rad(90 + 60 * k))) for k in range(6)]
            for k in range(6):
                k1 = (k + 1) % 6
                tris += [(b + k, b + k1, b + 6 + k1), (b + k, b + 6 + k1, b + 6 + k)]
    solid2d(mat, F, P2, tris, c0, c1)


def screw(F, a, b, c, r=0.0022, h=0.0012, mat=None):
    """A pan head with a socket recess, standing on the frame's plane at (a, b, c), along w."""
    lathe(mat or M_SCREW, F.p(a, b, c - 0.0001), F.w, [(0, r), (h * 0.55, r), (h * 0.9, r * 0.84), (h + 0.0001, r * 0.62), (h + 0.0001, r * 0.42), (h * 0.45, r * 0.34), (h * 0.45, 0)], 24)




def want(family):
    return not ONLY or family in ONLY


# ---------------------------------------------------------------------------------------------------------------------
# 1. power shelf fronts: a cage edge, a row of hot-swap power modules and a shelf controller over each shelf's face
# ---------------------------------------------------------------------------------------------------------------------
SHELF = dict(back_air=0.0002,       # the kit's back plane stands this far in front of the bezel's front (touching is 0.3 mm)
             nose=0.0106,           # a module's face stands this far in front of the back plane
             lip=0.0012,            # cage sheet thickness
             reveal=0.0005,         # air round each module's face
             margin=0.0045,         # face edge to the grille opening
             handle_zone=0.026,     # width kept beside the grille for handle, latch and lights (flat modules)
             handle_proud=0.017, handle_r=0.0022, handle_bend=0.005,
             hex_pitch=0.0050, hex_flats=0.0040, hex_pitch_small=0.0038, hex_flats_small=0.0030, grille_sheet=0.0010, grille_back=0.0022,
             controller_min=0.020)  # a strip narrower than this beside the modules gets no controller
if 'site' in OPTS:
    SHELF['back_air'] = 0.0001       # its bars' fronts are 0.1 mm further back at their edges
SHELVES = []
# the six perforated sheets of a shelf front, x from and to, on the high-detail rack (12/09/2026)
SITE_PANELS = [(-0.18004, -0.1259), (-0.11215, -0.05801), (-0.04426, 0.00988), (0.02363, 0.07777), (0.09152, 0.14566), (0.15941, 0.21355)]


def measure_shelves():
    """Every power shelf front, from the bezel meshes: its outline, the face plane, the bezel's front, the perforated
    panels the site drew (one a module), the take-apart group, and what else stands in front of the face."""
    bez = tri_sel(mats=['Power shelf bezel'])
    if not bez.any():
        return
    grp = group_of(bez)
    if len(grp) != 1:
        refuse(f'the power shelf bezels are in more than one take-apart group: {grp}')
    P = RP[bez]
    zface, zfront = float(P[:, :, 2].min()), float(P[:, :, 2].max())
    thin = P[:, :, 2].max(axis=1) < zface + 0.001            # the perforated sheets lie on the face plane
    rs = runs(P[:, :, 1].ravel(), 0.0015)
    full = [q for q in rs if q[1] - q[0] >= 0.02]
    frames_only = not full                                   # the site's own rack: each shelf a pair of bars (a rail and its bead), no sheets
    if frames_only:
        rs = runs(P[:, :, 1].ravel(), 0.003)
        if len(rs) % 2:
            refuse(f'the power shelf bezels are not pairs of bars: {len(rs)}')
        full = [(rs[i][0], rs[i + 1][1]) for i in range(0, len(rs), 2)]
        rs = full
        zface = float(P[:, :, 2].min()) - 0.01035          # the shelf's printed face, that far behind the frame's back
    if not full:
        return
    hs = float(np.median([q[1] - q[0] for q in full]))
    bars = [q for q in rs if q[1] - q[0] < 0.02]
    # a shelf the site drew with its two bars and no perforated sheets: a pair of bars one shelf height apart
    bare = [(a[0], b[1]) for i, a in enumerate(bars) for b in bars[i + 1:] if abs((b[1] - a[0]) - hs) < 0.003]
    for y0, y1 in sorted(full + bare):
        m = (P[:, :, 1].min(axis=1) >= y0 - 1e-6) & (P[:, :, 1].max(axis=1) <= y1 + 1e-6)
        x0, x1 = float(P[m][:, :, 0].min()), float(P[m][:, :, 0].max())
        panels = runs(P[m & thin][:, :, 0].ravel(), 0.004) if (m & thin).any() and not frames_only else list(SITE_PANELS) if frames_only else []
        # what else stands in front of the face plane inside this outline and is at least half the shelf wide: not the shelf's own
        other = tri_sel((x0, y0, zface + 0.0002), (x1, y1, zfront + 0.06)) & ~bez
        blocked = []
        for lo, hi, ids in islands(other):
            if hi[0] - lo[0] > 0.5 * (x1 - x0) and hi[2] > zface + 0.0002 and hi[1] - lo[1] > 0.004:
                blocked.append((float(max(lo[1], y0)), float(min(hi[1], y1)), RMATS[RTM[ids[0]]], RGRPS[RTG[ids[0]]]))
        free = [(y0, y1)]
        for b0, b1, _m, _g in blocked:
            free = [seg for f0, f1 in free for seg in ((f0, min(f1, b0 - 0.0005)), (max(f0, b1 + 0.0005), f1)) if seg[1] - seg[0] > 0.01]
        if not free:
            NOTES.append(f'the shelf front at y {r5(y0)} to {r5(y1)} is wholly behind other parts: not built')
            continue
        f0, f1 = max(free, key=lambda s: s[1] - s[0])
        SHELVES.append({'i': len(SHELVES), 'x': (x0, x1), 'y': (y0, y1), 'free_y': (f0, f1), 'z_face': zface, 'z_front': zfront,
                        'group': grp[0], 'panels': panels, 'blocked': blocked, 'panels_from': None})
    for sh in SHELVES:                                       # a shelf without sheets takes its module places from the nearest shelf that has them
        if not sh['panels']:
            src = min((o for o in SHELVES if o['panels']), key=lambda o: abs(o['y'][0] - sh['y'][0]), default=None)
            if src:
                sh['panels'], sh['panels_from'] = src['panels'], src['i']


def handle(F, pA, pB, c, proud, r, bend, mat=M_HANDLE):
    """A U-shaped pull handle of round bar between two feet (a, b) on the plane c, standing proud of it."""
    A, B = F.p(pA[0], pA[1], c - 0.0006), F.p(pB[0], pB[1], c - 0.0006)
    d = (B - A).normalized()
    top = c + proud
    cA, cB = F.p(pA[0], pA[1], top - bend) + d * bend, F.p(pB[0], pB[1], top - bend) - d * bend
    path = [A] + arc(cA, -d, F.w, bend, 0, 90, 6) + arc(cB, F.w, d, bend, 0, 90, 6)[0:] + [B]
    tube(mat, path, r, 24)
    for q in (pA, pB):
        lathe(M_SCREW, F.p(q[0], q[1], c - 0.0001), F.w, [(0, r + 0.0016), (0.0010, r + 0.0016), (0.0016, r + 0.0006)], 24)


def led(F, a, b, c, mat):
    lathe(M_LENS, F.p(a, b, c - 0.0001), F.w, [(0, 0.0023), (0.0005, 0.0023), (0.0007, 0.0019)], 24)
    lathe(mat, F.p(a, b, c + 0.0002), F.w, [(0, 0.0012), (0.0007, 0.0012), (0.0011, 0.0008), (0.0012, 0)], 24)


def fan(F, ca, cb, rf, c0, c1):
    """A fan seen through a grille: hub and nine blades, between c0 and c1."""
    rh = rf * 0.36
    cm = (c0 + c1) / 2
    lathe(M_FAN, F.p(ca, cb, c0), F.w, [(0, 0), (0, rh), (c1 - c0 - 0.0008, rh), (c1 - c0 - 0.0002, rh * 0.82), (c1 - c0, 0)], 32)
    chord = min(0.0100, (c1 - c0 - 0.0006) / sin(rad(30)), rf * 0.62)
    C = F.p(ca, cb, cm)
    lathe(M_LENS, F.p(ca, cb, c1 - 0.00005), F.w, [(0, rh * 0.62), (0.00025, rh * 0.62), (0.00025, 0)], 32)     # the hub's foil label, blank
    for k in range(9):
        t = 2 * pi * k / 9
        ur = F.u * cos(t) + F.v * sin(t)
        tg = F.v * cos(t) - F.u * sin(t)
        B = Frame(C, ur, tg * cos(rad(30)) + F.w * sin(rad(30)))
        box(M_FAN, B, rh * 0.85, rf - 0.0006, -chord / 2, chord / 2, -0.0004, 0.0004, bev=0.00012)


def power_module(F, W, H):
    """One hot-swap power module's face in a cell W by H (frame at the cell's lower left, on the kit's back plane)."""
    S = SHELF
    g, D, m = S['reveal'], S['nose'], S['margin']
    tall = H > 1.3 * W
    box(M_CAVITY, F, 0, W, 0, H, 0, 0.0006, bev=0)
    holes = []
    if tall:
        oa0, oa1 = g + m, W - g - m
        ob1 = H - g - m
        ob0 = ob1 - (oa1 - oa0)
        sl = [ob0 - 0.0075 - 0.0055 * k for k in range(3)]
        holes += [stadium(oa0 + 0.004, oa1 - 0.004, b - 0.0015, b + 0.0015) for b in sl]
        low = sl[-1] - 0.0055                                # everything below this height is the handle zone
        hb = min(0.026, low * 0.62)
        hA, hB = (0.016, hb), (W - 0.016, hb)
        latch = (0.007, 0.007 + min(0.024, W * 0.36), 0.0055, 0.0155)
        leds = [(W - 0.011 - 0.0062 * k, low - 0.0045) for k in range(3)]
        label = (0.0135, W - 0.034, low - 0.0075, low - 0.0020)
        screws = [(W - 0.0075, 0.0080), (0.0075, low - 0.0048)]
    else:
        oa0, oa1 = g + m, W - g - m - S['handle_zone']
        ob0, ob1 = g + m, H - g - m
        hx = oa1 + 0.0105
        hb = max(0.0070, H * 0.20)
        hA, hB = (hx, hb), (hx, H - hb)
        lw = 0.0068
        latch = (W - g - 0.0030 - lw, W - g - 0.0030, 0.0050, 0.0050 + min(0.016, H * 0.42))
        leds = [(W - g - 0.0030 - lw / 2, H - 0.0058 - 0.0052 * k) for k in range(2 if H < 0.05 else 3)]
        label = None if H < 0.05 else (oa1 + 0.004, W - 0.004, H * 0.5 - 0.003, H * 0.5 + 0.003)
        screws = [(oa1 + 0.0105, 0.0040)] if H >= 0.05 else []
    opening = rrect(oa0, oa1, ob0, ob1, 0.0020)
    plate(M_FACE, F, rrect(g, W - g, g, H - g, 0.0012), 0.0006, D, holes=[opening] + holes, bev=0.0006)
    ca, wo, ho = (oa0 + oa1) / 2, oa1 - oa0, ob1 - ob0
    fine = min(wo, ho) < 0.04                                # a 1U module's grille: a finer honeycomb
    honeycomb(M_GRILLE, F, ca, (ob0 + ob1) / 2, wo + 0.0016, ho + 0.0016, D - S['grille_back'] - S['grille_sheet'], D - S['grille_back'],
              S['hex_pitch_small'] if fine else S['hex_pitch'], S['hex_flats_small'] if fine else S['hex_flats'])
    two = ho > 1.6 * wo
    rf = min(wo, ho / (2 if two else 1)) / 2 - 0.0012
    for cb in ([ob0 + ho * 0.25, ob0 + ho * 0.75] if two else [(ob0 + ob1) / 2]):
        fan(F, ca, cb, rf, 0.0010, D - S['grille_back'] - S['grille_sheet'] - 0.0012)
    hr = S['handle_r'] if min(W, H) > 0.05 else 0.0018
    handle(F, hA, hB, D, S['handle_proud'] if min(W, H) > 0.05 else 0.013, hr, S['handle_bend'] if min(W, H) > 0.05 else 0.004)
    # the release lever: a green thumb piece on a pivot, three ribs across it
    la0, la1, lb0, lb1 = latch
    plate(M_LATCH, F, rrect(la0, la1, lb0, lb1, 0.0016), D - 0.0002, D + 0.0038, bev=0.0007)
    along_a = (la1 - la0) > (lb1 - lb0)
    for k in range(3):
        if along_a:
            a = la0 + 0.004 + 0.0028 * k
            box(M_LATCH, F, a, a + 0.0012, lb0 + 0.0016, lb1 - 0.0016, D + 0.0036, D + 0.0046, bev=0.0003)
        else:
            b = lb0 + 0.004 + 0.0028 * k
            box(M_LATCH, F, la0 + 0.0016, la1 - 0.0016, b, b + 0.0012, D + 0.0036, D + 0.0046, bev=0.0003)
    pv = (la1 - 0.0034, (lb0 + lb1) / 2) if along_a else ((la0 + la1) / 2, lb1 - 0.0034)
    lathe(M_SCREW, F.p(pv[0], pv[1], D + 0.0036), F.w, [(0, 0.0019), (0.0007, 0.0019), (0.0011, 0.0013), (0.0011, 0.0008), (0.0005, 0.0006), (0.0005, 0)], 24)
    for k, (a, b) in enumerate(leds):
        led(F, a, b, D, M_LEDA if k == len(leds) - 1 else M_LEDG)
    if label:
        plate(M_LABEL, F, rrect(label[0], label[1], label[2], label[3], 0.0006), D - 0.0002, D + 0.0004, bev=0.00015)
    for a, b in screws:
        screw(F, a, b, D)


def rj45(F, a0, b0, D):
    """A network jack: the opening's dark lining, eight contacts, two link lights above it. Returns the opening."""
    w, h = 0.0117, 0.0085
    box(M_PORT, F, a0 - 0.0006, a0 + w + 0.0006, b0 - 0.0006, b0 + h + 0.0006, 0.0006, 0.0018, bev=0)
    for k in range(8):
        a = a0 + 0.0020 + 0.00102 * k
        box(M_GOLD, F, a, a + 0.00046, b0 + h - 0.0022, b0 + h - 0.0017, 0.0018, D - 0.0030, bev=0.0001)
    return [(a0, b0), (a0 + w, b0), (a0 + w, b0 + h - 0.0022), (a0 + w - 0.0030, b0 + h - 0.0022), (a0 + w - 0.0030, b0 + h),
            (a0 + 0.0030, b0 + h), (a0 + 0.0030, b0 + h - 0.0022), (a0, b0 + h - 0.0022)]


def controller_module(F, W, H):
    """The shelf's controller in a narrow cell: jacks for the management network, status lights, a captive screw."""
    S = SHELF
    g, D = S['reveal'], S['nose']
    box(M_CAVITY, F, 0, W, 0, H, 0, 0.0006, bev=0)
    tall = H > 0.06
    ports = []
    if W - 2 * g >= 0.0117 + 0.008:
        ca = W / 2 - 0.0117 / 2
        if tall:
            ports = [(ca, H - 0.020 - 0.0125 * k) for k in range(2)]
        elif W - 2 * g >= 2 * 0.0117 + 0.012 and H < 0.03:
            ports = [(W / 2 - 0.0117 - 0.0012, H / 2 - 0.0042), (W / 2 + 0.0012, H / 2 - 0.0042)]
        else:
            ports = [(ca, H - 0.0045 - 0.0085)]
    holes = [rj45(F, a, b, D) for a, b in ports]
    slots = []
    if tall:                                                 # a short vent field under the jacks
        slots = [stadium(g + 0.006, W - g - 0.006, b - 0.0012, b + 0.0012) for b in [H * 0.5 - 0.0045 * k for k in range(4)]]
    plate(M_FACE, F, rrect(g, W - g, g, H - g, 0.0012), 0.0006, D, holes=holes + slots, bev=0.0006)
    if tall:
        for k in range(3):
            led(F, W / 2 - 0.0062 + 0.0062 * k, H - 0.0070, D, M_LEDA if k == 2 else M_LEDG)
        plate(M_LABEL, F, rrect(g + 0.005, W - g - 0.005, H * 0.24, H * 0.24 + 0.007, 0.0006), D - 0.0002, D + 0.0004, bev=0.00015)
        ts = (W / 2, 0.0115)
    else:
        for k in range(2):
            led(F, g + 0.0050, H / 2 - 0.0030 + 0.0060 * k, D, M_LEDA if k == 0 else M_LEDG)
        ts = (W - g - 0.0062, H / 2) if W > 0.034 else None
    if ts:                                                   # a captive thumbscrew: knurled head, slot ring, on a washer
        lathe(M_SCREW, F.p(ts[0], ts[1], D - 0.0001), F.w, [(0, 0.0052), (0.0008, 0.0052), (0.0012, 0.0046)], 24)
        lathe(M_HANDLE, F.p(ts[0], ts[1], D + 0.0010), F.w, [(0, 0.0030), (0.0012, 0.0030), (0.0016, 0.0044, 1), (0.0056, 0.0044, 1), (0.0062, 0.0038), (0.0062, 0.0022),
                                                           (0.0050, 0.0018), (0.0050, 0)], 32, flutes=(2, 1, 0.00035))


def build_shelves():
    S = SHELF
    for sh in SHELVES:
        k = sh['i']
        x0, x1 = sh['x']
        y0, y1 = sh['free_y']
        zb = sh['z_front'] + S['back_air']
        # the site's rack has a small bright retention ear at each end of a tray front, 6 mm of it behind the shelf's edge
        ears = [((x0 - 0.017, y0, zb), (x0 + 0.0072, y1, zb + 0.0115)), ((x1 - 0.0072, y0, zb), (x1 + 0.017, y1, zb + 0.0115))] if 'site' in OPTS else []
        W, H, t, D = x1 - x0, y1 - y0, S['lip'], S['nose']
        F0 = FX((x0, y0, zb))
        # module cells: one over each perforated panel the site drew, as wide as their pitch
        pan = sorted(sh['panels'])
        if len(pan) >= 2:
            ctr = [(a + b) / 2 for a, b in pan]
            pitch = float(np.median(np.diff(ctr)))
            cells = [(c - pitch / 2 - x0, c + pitch / 2 - x0) for c in ctr]
        else:
            pitch = (W - 2 * t) / 6
            cells = [(t + pitch * i, t + pitch * (i + 1)) for i in range(6)]
        cells = [(max(a, t), min(b, W - t)) for a, b in cells]
        ctl = None
        if cells[0][0] - t >= S['controller_min']:
            ctl = (t, cells[0][0])
        elif W - t - cells[-1][1] >= S['controller_min']:
            ctl = (cells[-1][1], W - t)
        stand_in = {'what': f'power shelf {k} front: the bezel\'s perforated sheets, bars and handles ({len(pan)} sheets)',
                    'lo': r5v((x0, sh['y'][0], sh['z_face'])), 'hi': r5v((x1, sh['y'][1], sh['z_front']))}
        meas = {'shelf_x': r5v(sh['x']), 'shelf_y': r5v(sh['y']), 'built_over_y': r5v(sh['free_y']), 'z_face': r5(sh['z_face']), 'bezel_front_z': r5(sh['z_front']),
                'site_panels_x': [r5v(p) for p in pan], 'site_panels_taken_from_shelf': sh['panels_from'], 'module_pitch': r5(pitch), 'blocked_by': [[r5(a), r5(b), m_, g_] for a, b, m_, g_ in sh['blocked']]}
        piece(f'shelf {k} cage', sh['group'], 'the shelf chassis\'s front edge: top and bottom lips, end walls, a divider between modules',
              covers=[stand_in], seat='existing', measured=meas, chosen={'sheet_mm': t * 1000, 'depth_mm': (D - 0.0012) * 1000}, layers='as the power shelves', may_enter=ears)
        box(M_ZINC, F0, 0, W, 0, t, 0, D - 0.0012, bev=0.0003)
        box(M_ZINC, F0, 0, W, H - t, H, 0, D - 0.0012, bev=0.0003)
        box(M_ZINC, F0, 0, t, t, H - t, 0, D - 0.0012, bev=0.0003)
        box(M_ZINC, F0, W - t, W, t, H - t, 0, D - 0.0012, bev=0.0003)
        edges = sorted({round(a, 6) for a, b in cells} | {round(b, 6) for a, b in cells} | ({round(ctl[0], 6), round(ctl[1], 6)} if ctl else set()))
        for e in edges:
            if t + 0.002 < e < W - t - 0.002:
                box(M_ZINC, F0, e - 0.0005, e + 0.0005, t, H - t, 0, D - 0.0018, bev=0.0002)
        for j, (a, b) in enumerate(cells):
            piece(f'shelf {k} module {j}', sh['group'], 'a hot-swap power module\'s face: honeycomb grille over a fan, pull handle, green release lever, status lights',
                  covers=[stand_in], seat=f'shelf {k} cage', layers='as the power shelves', may_enter=ears,
                  measured={'cell_x': r5v((x0 + a, x0 + b)), 'over_site_panel_x': r5v(pan[j]) if j < len(pan) else None},
                  chosen={'representative': 'an Open Rack style rectifier front; no public drawing of this shelf\'s modules was used',
                          'cell_mm': [round((b - a - 0.001) * 1000, 2), round((H - 2 * t) * 1000, 2)]},
                  riders='the green and amber light pipes are their own materials (the green is emissive)')
            power_module(F0.at(a + 0.0005, t, 0), b - a - 0.001, H - 2 * t)
        if ctl:
            piece(f'shelf {k} controller', sh['group'], 'the shelf controller\'s face in the strip beside the modules: network jacks, status lights, captive screw',
                  covers=[stand_in], seat=f'shelf {k} cage', layers='as the power shelves', may_enter=ears, chosen={'representative': 'no public drawing; a generic shelf management module'})
            controller_module(F0.at(ctl[0] + (0.0 if ctl[0] <= t + 1e-6 else 0.0005), t, 0), ctl[1] - ctl[0] - 0.0005, H - 2 * t)


if want('shelves'):
    measure_shelves()
    build_shelves()
    for sh in SHELVES:
        print(f'{TAGP}_MEASURED shelf {sh["i"]}: x {r5v(sh["x"])} y {r5v(sh["y"])} built over y {r5v(sh["free_y"])}, face z {r5(sh["z_face"])}, bezel front z {r5(sh["z_front"])}, '
              f'group {sh["group"]}, {len(sh["panels"])} site panels, blocked by {[(r5(a), r5(b), m_) for a, b, m_, _g in sh["blocked"]]}')


# ---------------------------------------------------------------------------------------------------------------------
# 2. busway tap-off units: an enclosure with a hinged door round each tap-off box the site drew, fixed to the busway
# ---------------------------------------------------------------------------------------------------------------------
TAP = dict(wall=0.0015, air=0.0015, door_air=0.004, door_sheet=0.0018, reveal=0.0012, seam=0.001, big=0.006,
           mast_air=0.002, mast_wall=0.002, arm_w=0.036, arm_t=0.004, arm_up=0.050, gland_plate=0.074)
TAPS = []
NOT_TAP = ('Busway', 'Rack feed cable', 'Cord grip', 'Optical patch', 'fiber trunk')


def measure_taps():
    """Every tap-off box: its body, which side is its front, how far the site's detail stands out of each face, the
    large things on its sides, the cord and its grip under it, what stands between it and the busway, the busway."""
    body = tri_sel(mats=['Tap-off powder-coated'])
    bw = tri_sel(mats=['Busway extruded'])
    if not body.any() or not bw.any():
        return
    bus = islands(bw)
    for lo, hi, ids in islands(body):
        if min(hi - lo) < 0.08:
            continue                                         # a latch or a hasp of the same material: an extra, below
        xc, zc = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
        mine = np.zeros(len(RT), dtype=bool)
        mine[ids] = True
        near = tri_sel(lo - 0.03, hi + 0.03) & ~mine & ~tri_sel(mats=NOT_TAP)
        bway = next(((blo, bhi) for blo, bhi, _i in bus if blo[2] < zc < bhi[2]), None)
        if bway is None:
            refuse(f'the tap-off box at x {r5(xc)}, z {r5(zc)} has no busway over it')
        near &= RLO[:, 1] < hi[1] - 0.004
        # between the box and the busway, within the box's footprint: the site's saddle and jaws (not the hanger beside it)
        above = (tri_sel((lo[0], hi[1] - 0.004, lo[2]), (hi[0], bway[0][1] + 0.001, hi[2])) & ~mine & ~tri_sel(mats=NOT_TAP) & (RLO[:, 1] >= hi[1] - 0.004)
                 & (RLO[:, 0] >= lo[0] - 1e-6) & (RHI[:, 0] <= hi[0] + 1e-6) & (RLO[:, 2] >= lo[2] - 1e-6) & (RHI[:, 2] <= hi[2] + 1e-6))
        isl = islands(near)
        out = {'x-': 0.0, 'x+': 0.0, 'z-': 0.0, 'z+': 0.0, 'y-': 0.0}
        extras, count = [], {'z-': 0, 'z+': 0}
        for elo, ehi, eids in isl:
            d = {'x-': lo[0] - elo[0], 'x+': ehi[0] - hi[0], 'z-': lo[2] - elo[2], 'z+': ehi[2] - hi[2], 'y-': lo[1] - elo[1]}
            side = max(d, key=d.get)
            if d[side] <= 1e-5:
                continue
            if side in count:
                count[side] += len(eids)
            if d[side] > TAP['big'] and side[0] == 'x':
                extras.append({'side': side, 'lo': elo, 'hi': ehi, 'material': RMATS[RTM[eids[0]]], 'group': RGRPS[RTG[eids[0]]]})
            else:
                out[side] = max(out[side], float(d[side]))
        front = 'z+' if count['z+'] >= count['z-'] else 'z-'
        if 'site' in OPTS:                                   # the screws on its sides and the lug on its right, which only the high-detail rack has: as measured there 12/09/2026
            out['x-'], out['x+'] = 0.0025, 0.0030
            extras.append({'side': 'x+', 'lo': np.array([hi[0], lo[1] + 0.022, lo[2] + 0.022]), 'hi': np.array([hi[0] + 0.012, lo[1] + 0.038, lo[2] + 0.038]),
                           'material': 'Tap-off powder-coated steel', 'group': 'frame'})
        grip = tri_sel((lo[0], lo[1] - 0.06, lo[2]), (hi[0], lo[1] + 0.001, hi[2]), mats=['Cord grip'])
        if not grip.any():
            refuse(f'the tap-off box at x {r5(xc)}, z {r5(zc)} has no cord grip under it')
        glo, ghi = bounds(grip)
        sad = bounds(above)
        gx, gz = float(glo[0] + ghi[0]) / 2, float(glo[2] + ghi[2]) / 2
        TAPS.append({'i': len(TAPS), 'lo': lo, 'hi': hi, 'front': front, 'out': out, 'extras': extras, 'groups': sorted({RGRPS[g] for g in np.unique(RTG[near | above])}),
                     'grip': {'x': gx, 'z': gz, 'r': radius_about(grip, gx, gz), 'y': (float(glo[1]), float(ghi[1]))},
                     'saddle': sad, 'busway': bway, 'body_group': group_of(mine), 'not_mine': ~(above | mine | tri_sel(mats=NOT_TAP))})


def hexhead(mat, p, d, r, h, ref=None):
    """A hexagon bolt head standing on p along d (r to the corners), with a washer under it."""
    lathe(mat, Vector(p) - Vector(d).normalized() * 0.0001, d, [(0, 0), (0, r * 1.22), (0.0012, r * 1.22), (0.0012, 0)])
    lathe(mat, Vector(p) + Vector(d).normalized() * 0.0011, d, [(0, r), (h - 0.0006, r), (h, r * 0.86), (h, 0)], 6, poly=True, ref=ref)


def build_tap(tp):
    Tp = TAP
    lo, hi = tp['lo'], tp['hi']
    sx = 1.0 if tp['front'] == 'z+' else -1.0
    zf = hi[2] if sx > 0 else lo[2]
    xc = (lo[0] + hi[0]) / 2
    L = Frame((xc, lo[1], zf), (sx, 0, 0), (0, 1, 0))        # a across the door, b up, c out of the front
    hw, Hb, Db = (hi[0] - lo[0]) / 2, hi[1] - lo[1], hi[2] - lo[2]
    o = tp['out']
    oL, oR = (o['x-'], o['x+']) if sx > 0 else (o['x+'], o['x-'])
    oF, oK = (o['z+'], o['z-']) if sx > 0 else (o['z-'], o['z+'])
    t, air = Tp['wall'], Tp['air']
    aL, aR = -hw - oL - air, hw + oR + air                   # the inside of the walls
    bB, bT = -air, Hb + air                                  # under the box stands only the cord's own grip and nut
    cK = -Db - oK - air
    dz = oF + Tp['door_air'] + Tp['door_sheet']              # the door's front plane
    k = tp['i']
    name = f'tap-off {k}'
    wlo = L.p(aL - t, bB - t, cK - t)
    whi = L.p(aR + t, bT + t, dz)
    stand = [{'what': 'the site\'s tap-off box with its breakers, vents, screws, hasp and label', 'lo': r5v(np.minimum(lo, [lo[0] - o['x-'], lo[1], lo[2] - o['z-']])),
              'hi': r5v(np.maximum(hi, [hi[0] + o['x+'], hi[1], hi[2] + o['z+']]))}]
    enter = [(np.array(lo) - 0.03, np.array([hi[0] + 0.03, tp['busway'][0][1] + 0.0005, hi[2] + 0.03]))]
    if tp['saddle'] is not None:                             # the site's jaws go on up into the busway
        enter.append((tp['saddle'][0] - 0.001, tp['saddle'][1] + 0.001))
    piece(f'{name} enclosure', 'frame', 'busway tap-off unit: sheet-steel enclosure round the site\'s box, a hinged door with seal, two hinges, two quarter-turn latches, '
          'a rotary disconnect handle, three phase lamps, a blank rating plate, pressed louvres',
          covers=stand, seat='existing', may_enter=enter,
          measured={'box_lo': r5v(lo), 'box_hi': r5v(hi), 'front': tp['front'], 'site_detail_stands_out_m': {s_: r5(v) for s_, v in o.items() if s_ != 'y-'},
                    'site_detail_groups': tp['groups'], 'box_group': tp['body_group'],
                    'side_parts': [{'side': ex['side'], 'lo': r5v(ex['lo']), 'hi': r5v(ex['hi']), 'material': ex['material'], 'group': ex['group']} for ex in tp['extras']],
                    'cord_grip': {'x': r5(tp['grip']['x']), 'z': r5(tp['grip']['z']), 'r': r5(tp['grip']['r']), 'y': r5v(tp['grip']['y'])},
                    'saddle_and_jaws': None if tp['saddle'] is None else [r5v(tp['saddle'][0]), r5v(tp['saddle'][1])],
                    'busway': [r5v(tp['busway'][0]), r5v(tp['busway'][1])]},
          chosen={'representative': 'a generic plug-in tap-off unit; no maker\'s drawing was used', 'sheet_mm': t * 1000, 'door_stands_mm': round(dz * 1000, 2)},
          layers='as the rack feed (power)',
          riders='the site\'s breaker toggles, panel and upper screws are in take-apart group "top", which lifts 0.35 m: taken apart they leave this enclosure through its roof. '
                 'The site\'s letter label (A or B) is inside the door and no longer shows. The lamps are emissive')
    outer = rrect(aL - t, aR + t, bB - t, bT + t, 0.004)
    inner = rrect(aL, aR, bB, bT, 0.0025)
    plate(M_ENC, L, outer, cK, 0.003, holes=[inner], bev=0.0004)                 # the four walls, one bent sheet
    plate(M_ENC, L, outer, cK - t, cK, bev0=0.0006)                               # the back
    plate(M_GASKET, L, inset(outer, 0.0008), 0.003, 0.003 + Tp['seam'], holes=[inset(inner, -0.0002)])      # the door seal, seen as the seam
    dout = inset(outer, Tp['reveal'])
    plate(M_ENCD, L, dout, 0.003 + Tp['seam'], dz - Tp['door_sheet'], holes=[inset(dout, 0.0016)])          # the door's returns
    plate(M_ENCD, L, dout, dz - Tp['door_sheet'], dz, bev=0.0007)                                         # the door's skin
    # two hinges on the left edge: a leaf on the wall, a leaf on the door, a barrel with a pin
    ah = aL - t
    for bh in (Hb * 0.24, Hb * 0.76):
        box(M_CLAMP, L, ah - 0.0012, ah, bh - 0.017, bh + 0.017, -0.024, 0.0026, bev=0.0003)
        box(M_CLAMP, L, ah - 0.0012, ah + Tp['reveal'], bh - 0.017, bh + 0.017, 0.0044, dz - 0.003, bev=0.0003)
        lathe(M_CLAMP, L.p(ah - 0.0040, bh - 0.017, 0.0035), L.v, [(0, 0), (0, 0.0040), (0.034, 0.0040), (0.034, 0)], 24)
        lathe(M_SCREW, L.p(ah - 0.0040, bh - 0.0185, 0.0035), L.v, [(0, 0), (0.0002, 0.0022), (0.0015, 0.0022), (0.0015, 0)], 24)
        lathe(M_SCREW, L.p(ah - 0.0040, bh + 0.017, 0.0035), L.v, [(0, 0), (0, 0.0022), (0.0013, 0.0022), (0.0015, 0)], 24)
    # two quarter-turn latches on the right edge
    for bl in (Hb * 0.16, Hb * 0.84):
        al = aR - 0.012
        lathe(M_SCREW, L.p(al, bl, dz - 0.0001), L.w, [(0, 0), (0, 0.0085), (0.0016, 0.0085), (0.0022, 0.0070), (0.0022, 0)], 32)
        plate(M_KNOB, L.at(al, bl, 0).turned(90), stadium(-0.0095, 0.0095, -0.0032, 0.0032), dz + 0.0020, dz + 0.0085, bev=0.0010)
    # the rotary disconnect: a plate with four screws, a hub, a grip standing upright (on)
    ha, hbv = aR - 0.060, Hb * 0.56
    plate(M_LABEL, L, rrect(ha - 0.034, ha + 0.034, hbv - 0.034, hbv + 0.034, 0.005), dz - 0.0001, dz + 0.0016, bev=0.0004)
    for da in (-0.027, 0.027):
        for db in (-0.027, 0.027):
            screw(L, ha + da, hbv + db, dz + 0.0016, r=0.0026, h=0.0014)
    lathe(M_KNOB, L.p(ha, hbv, dz + 0.0015), L.w, [(0, 0), (0, 0.0190), (0.0050, 0.0190), (0.0075, 0.0165), (0.0110, 0.0165), (0.0110, 0)], 32)
    plate(M_KNOB, L.at(ha, hbv, 0), stadium(-0.0085, 0.0085, -0.031, 0.031), dz + 0.0120, dz + 0.0270, bev=0.0022)
    box(M_LABEL, L, ha - 0.0012, ha + 0.0012, hbv + 0.016, hbv + 0.028, dz + 0.0268, dz + 0.0274, bev=0.0002)     # the pointer line
    # three phase lamps and a blank rating plate
    la = aL + 0.040
    for q in range(3):
        a = la + 0.021 * q
        lathe(M_LENS, L.p(a, Hb * 0.80, dz - 0.0001), L.w, [(0, 0), (0, 0.0078), (0.0030, 0.0078), (0.0038, 0.0066), (0.0038, 0)], 32)
        lathe(M_LAMP, L.p(a, Hb * 0.80, dz + 0.0036), L.w, [(0, 0), (0, 0.0052), (0.0012, 0.0050), (0.0024, 0.0036), (0.0030, 0)], 24)
    plate(M_LABEL, L, rrect(la - 0.010, la + 0.052, Hb * 0.61, Hb * 0.61 + 0.018, 0.0012), dz - 0.0001, dz + 0.0007, bev=0.0002)
    for a in (la - 0.0065, la + 0.0485):
        lathe(M_SCREW, L.p(a, Hb * 0.61 + 0.009, dz + 0.0006), L.w, [(0, 0), (0, 0.0014), (0.0005, 0.0012), (0.0007, 0)], 24)
    # pressed louvres: a row low on the door, a column on either side wall (a hood over a dark slot)
    for q in range(5):
        b = Hb * 0.12 + 0.0105 * q
        box(M_CAVITY, L, aL + 0.030, aR - 0.030, b - 0.0022, b - 0.0004, dz - 0.0001, dz + 0.0003, bev=0)
        plate(M_ENCD, Frame(L.p(0, b, dz - 0.0001), L.w, L.v * -1.0), [(0, 0), (0.0026, 0), (0.0026, 0.0010), (0.0001, 0.0042)], aL + 0.028, aR - 0.028)
    for side, aw, sgn in (('L', aL - t, -1.0), ('R', aR + t, 1.0)):
        for q in range(6):
            b = Hb * 0.36 + 0.013 * q
            Fs = Frame(L.p(aw, b, 0), L.u * sgn, L.v * -1.0)
            box(M_CAVITY, L, aw - 0.0001 if sgn > 0 else aw - 0.0003, aw + 0.0003 if sgn > 0 else aw + 0.0001, b - 0.0026, b - 0.0004, -Db * 0.78, -Db * 0.22, bev=0)
            c0_, c1_ = (Db * 0.20, Db * 0.80) if sgn > 0 else (-Db * 0.80, -Db * 0.20)
            plate(M_ENC, Fs, [(-0.0001, 0), (0.0028, 0), (0.0028, 0.0010), (0.0001, 0.0048)], c0_, c1_)
    # a housing over each large thing on a side wall (the site's side latch): a metering module with a light
    for q, ex in enumerate(tp['extras']):
        elo, ehi = ex['lo'], ex['hi']
        a_out = (ehi[0] - xc) * sx if (ex['side'] == 'x+') == (sx > 0) else (elo[0] - xc) * sx
        right = a_out > 0
        aw = aR + t if right else aL - t
        a1 = a_out + (0.003 if right else -0.003)
        b0_, b1_ = elo[1] - lo[1] - 0.012, ehi[1] - lo[1] + 0.012
        c0_, c1_ = sorted(((elo[2] - zf) * sx, (ehi[2] - zf) * sx))
        c0_, c1_ = c0_ - 0.014, c1_ + 0.014
        box(M_ENC, L, min(aw, a1), max(aw, a1), b0_, b1_, c0_, c1_, bev=0.0012)
        Fo = Frame(L.p(a1, (b0_ + b1_) / 2, (c0_ + c1_) / 2), L.w * (1.0 if right else -1.0), L.v)      # looking out of the housing's face
        for da in (-1, 1):
            screw(Fo, da * ((c1_ - c0_) / 2 - 0.005), (b1_ - b0_) / 2 - 0.005, 0.0)
            screw(Fo, da * ((c1_ - c0_) / 2 - 0.005), -(b1_ - b0_) / 2 + 0.005, 0.0)
        led(Fo, 0.0, 0.0, 0.0, M_LEDG)
    # under the box: a gland plate with four screws and a hexagon locknut round the site's cord grip
    g = tp['grip']
    yb = L.p(0, bB - t, 0).y
    G = FYD((g['x'], yb, g['z']))                            # looking down: a = x, b = z, c downward
    hp = Tp['gland_plate'] / 2
    plate(M_GLAND, G, rrect(-hp, hp, -hp, hp, 0.006), -0.0001, 0.0020, holes=[circle(0, 0, g['r'] + 0.0006)], bev=0.0005)
    for da in (-1, 1):
        for db in (-1, 1):
            screw(G, da * (hp - 0.007), db * (hp - 0.007), 0.0020, r=0.0026, h=0.0014)
    rr = g['r'] + 0.0006
    plate(M_GLAND, G, [((rr + 0.0085) * cos(rad(60 * q_)), (rr + 0.0085) * sin(rad(60 * q_))) for q_ in range(6)], 0.0020, 0.0090, holes=[circle(0, 0, rr)], bev=0.0009)      # a hexagon locknut, round bore
    # on the box: a mast round the site's saddle and jaws up to the busway, with a flange, four bolts and a collar
    slo, shi = tp['saddle'] if tp['saddle'] is not None else (np.array([xc - 0.04, hi[1], (lo[2] + hi[2]) / 2 - 0.04]), np.array([xc + 0.04, hi[1], (lo[2] + hi[2]) / 2 + 0.04]))
    blo, bhi = tp['busway']
    ytop = L.p(0, bT + t, 0).y
    M = FY((0, 0, 0))                                        # a = z, b = x, c = y
    ma, mw = Tp['mast_air'], Tp['mast_wall']
    z0, z1 = max(float(slo[2]), float(blo[2]) + 0.004) - ma, min(float(shi[2]), float(bhi[2]) - 0.004) + ma
    x0, x1 = float(slo[0]) - ma, float(shi[0]) + ma
    # anything else that stands in the mast's way (on the DGX H100 rack a busway hanger crosses the site's saddle): the mast stops short of it
    way = islands(tri_sel((x0 - mw, ytop + 0.004, z0 - mw), (x1 + mw, float(blo[1]) - 0.001, z1 + mw)) & tp['not_mine'])
    narrowed = []
    for wlo_, whi_, wid in way:
        if (wlo_[0] + whi_[0]) / 2 < (x0 + x1) / 2:
            x0 = max(x0, float(whi_[0]) + 0.0045 + mw)        # the collar stands 3 mm outside the mast
        else:
            x1 = min(x1, float(wlo_[0]) - 0.0045 - mw)
        narrowed.append(f'{RGRPS[RTG[wid[0]]]} | {RMATS[RTM[wid[0]]]}')
    if narrowed:
        PIECES[_cur[0]]['measured']['mast_stops_short_of'] = sorted(set(narrowed))
        PIECES[_cur[0]]['riders'] += '. A busway hanger crosses the site\'s saddle here: the mast stops beside the hanger and the saddle\'s end shows between them'
    mo = rrect(z0 - mw, z1 + mw, x0 - mw, x1 + mw, 0.003)
    plate(M_ENC, M, mo, ytop, float(blo[1]) - 0.003, holes=[rrect(z0, z1, x0, x1, 0.0015)])
    plate(M_GASKET, M, inset(mo, -0.003), float(blo[1]) - 0.003, float(blo[1]), holes=[rrect(z0, z1, x0, x1, 0.0015)])
    rz0, rz1 = sorted((L.p(0, 0, cK - t).z, L.p(0, 0, 0.003).z))      # the roof's extent front to back
    fl = rrect(max(z0 - mw - 0.014, rz0 + 0.0015), min(z1 + mw + 0.014, rz1 - 0.0015), x0 - mw - 0.018, x1 + mw + 0.018, 0.003)
    plate(M_CLAMP, M, fl, ytop - 0.0001, ytop + 0.0025, holes=[inset(mo, 0.0002)], bev=0.0005)
    for zz in (z0 + 0.022, z1 - 0.022):
        for xx in (x0 - mw - 0.009, x1 + mw + 0.009):
            hexhead(M_SCREW, (xx, ytop + 0.0025, zz), (0, 1, 0), 0.0042, 0.0036)
    # two clamp arms up the busway's sides, each with a clamp bolt that bears on the busway
    xm = (x0 + x1) / 2
    for zs, sg in ((float(blo[2]), -1.0), (float(bhi[2]), 1.0)):
        zi, zo = zs + sg * 0.0015, zs + sg * (0.0015 + Tp['arm_t'])
        A = FX((0, 0, 0))
        box(M_CLAMP, A, xm - Tp['arm_w'] / 2, xm + Tp['arm_w'] / 2, ytop, float(blo[1]) + Tp['arm_up'], min(zi, zo), max(zi, zo), bev=0.0008)
        box(M_CLAMP, A, xm - Tp['arm_w'] / 2, xm + Tp['arm_w'] / 2, ytop, ytop + Tp['arm_t'], min(zo, zs - sg * 0.022), max(zo, zs - sg * 0.022), bev=0.0008)
        yb_ = float(blo[1]) + Tp['arm_up'] * 0.55
        lathe(M_SCREW, (xm, yb_, zs + sg * 0.0001), (0, 0, sg), [(0, 0), (0, 0.0030), (0.0015 + Tp['arm_t'], 0.0030), (0.0015 + Tp['arm_t'], 0)], 24)
        hexhead(M_SCREW, (xm, yb_, zo), (0, 0, sg), 0.0062, 0.0050)
    tp['bounds'] = (wlo, whi)


if want('taps'):
    measure_taps()
    for tp in TAPS:
        build_tap(tp)
        print(f'{TAGP}_MEASURED tap-off {tp["i"]}: box {r5v(tp["lo"])} to {r5v(tp["hi"])}, front {tp["front"]}, site detail stands out {dict((k_, r5(v)) for k_, v in tp["out"].items())}, '
              f'{len(tp["extras"])} large side parts, grip at x {r5(tp["grip"]["x"])} z {r5(tp["grip"]["z"])} r {r5(tp["grip"]["r"])}, busway bottom y {r5(tp["busway"][0][1])}, detail groups {tp["groups"]}')
# ---------------------------------------------------------------------------------------------------------------------
# 3. the coolant couplers that end open over the roof: a mating coupler, a drop hose, an isolation valve and the row's
#    supply and return pipes overhead, on their own hangers ("Loop ..." materials: the placement can leave them out)
# ---------------------------------------------------------------------------------------------------------------------
LOOP = dict(pipe_r=0.03015,         # DN50 pipe, 60.3 mm outside
            pipe_y_over_coupler=0.405, pipe_z_off=0.050, valve_drop=0.118, hanger_x=(-1.70, -0.85, 0.0, 0.75),
            rod_r=0.005, strut=0.041, rod_z_out=0.058)
COUPLERS = []


def measure_couplers():
    """The manifold couplers that stand over the roof and join nothing: centre, radius, top; the hose under them; the
    busway's length (the row pipes run as far) and the height the site's hanger rods reach."""
    roof = bounds(tri_sel((-0.2, 2.0, -0.2), (0.2, 2.6, 0.2), mats=['Fine graphite'], groups=['frame']))
    if roof is None:
        return
    roof_y = float(roof[1][1])
    man = tri_sel(mats=['Manifold brushed stainless']) & (RLO[:, 1] > roof_y)
    hose = islands(tri_sel(mats=['EPDM coolant hose']))
    bw = bounds(tri_sel(mats=['Busway extruded']))
    thin = tri_sel((-3, 3.0, -1), (3, 9, 1), groups=['frame']) & (RHI[:, 0] - RLO[:, 0] < 0.03) & (RHI[:, 2] - RLO[:, 2] < 0.03) & ~tri_sel(mats=['Optical patch', 'fiber trunk'])
    rod_tops = [float(q[1][1]) for q in islands(thin) if q[1][1] - q[0][1] > 0.3 and max(q[1][0] - q[0][0], q[1][2] - q[0][2]) < 0.03]
    for lo, hi, ids in islands(man):
        cx, cz = float(lo[0] + hi[0]) / 2, float(lo[2] + hi[2]) / 2
        hr = next((float(max(h1[0] - h0[0], h1[2] - h0[2])) / 2 for h0, h1, _i in hose if h0[0] < cx < h1[0]), 0.018)
        over = tri_sel((cx - 0.06, float(hi[1]) + 0.001, cz - 0.06), (cx + 0.06, float(hi[1]) + 0.9, cz + 0.06))
        isl_mask = np.zeros(len(RT), dtype=bool)
        isl_mask[ids] = True
        COUPLERS.append({'i': len(COUPLERS), 'x': cx, 'z': cz, 'r': radius_about(isl_mask, cx, cz), 'top': float(hi[1]), 'bottom': float(lo[1]),
                         'hose_r': hr, 'roof_y': roof_y, 'busway_x': (float(bw[0][0]), float(bw[1][0])) if bw else (-1.0, 1.0),
                         'rod_top': max(rod_tops) if rod_tops else None, 'group': group_of(tri_sel(mats=['Manifold brushed stainless']) & (RLO[:, 1] > roof_y)),
                         'clear_above': not over.any()})


def build_loop():
    if len(COUPLERS) != 2:
        if COUPLERS:
            NOTES.append(f'{len(COUPLERS)} roof couplers found: the overhead loop is built for two (supply and return)')
        return
    Lp = LOOP
    cs = sorted(COUPLERS, key=lambda c: c['x'])
    rp = Lp['pipe_r']
    yh = max(c['top'] for c in cs) + Lp['pipe_y_over_coupler']
    zc = sum(c['z'] for c in cs) / 2
    zpipe = {0: zc - Lp['pipe_z_off'], 1: zc + Lp['pipe_z_off']}     # the left coupler's pipe behind, the right one's in front
    x0, x1 = cs[0]['busway_x']
    rod_top = cs[0]['rod_top'] or (yh + 1.0)
    for k, c in enumerate(cs):
        cx, cz, rc, yt, rh = c['x'], c['z'], c['r'], c['top'], c['hose_r']
        zp = zpipe[k]
        piece(f'loop drop {k}', 'frame', 'on the open coupler: the mating quick-disconnect half with a knurled release sleeve, a crimped stainless-braid hose up to an isolation '
              'ball valve under the row pipe', covers=[{'what': 'the manifold coupler that ended open over the roof (it stays; this seats on its top face)',
                                                        'lo': r5v((cx - rc, c['bottom'], cz - rc)), 'hi': r5v((cx + rc, yt, cz + rc))}],
              seat='existing', measured={'coupler_centre': r5v((cx, yt, cz)), 'coupler_r': r5(rc), 'hose_r': r5(rh), 'nothing_stood_over_it': c['clear_above'], 'coupler_group': c['group']},
              chosen={'representative': 'a generic dripless coupler pair and a DN25 braided hose; the route up is chosen', 'hose_offset_m': r5(zp - cz)},
              layers='as the manifolds (heat)', riders='"Loop ..." materials only: leave the whole loop out by leaving those meshes out')
        up = Vector((0, 1, 0))
        P0 = Vector((cx, yt, cz))
        lathe(M_QD, P0, up, [(-0.004, rc + 0.0002), (-0.004, rc + 0.0016), (-0.003, rc + 0.0024), (0.004, rc + 0.0024), (0.004, rc + 0.0002)], 48, ring=True)    # its skirt, round the coupler's top
        lathe(M_QD, P0, up, [(0.0002, 0), (0.0002, rc + 0.0005), (0.003, rc + 0.0022), (0.021, rc + 0.0022), (0.025, rc - 0.005), (0.031, rc - 0.005), (0.031, 0)], 48)
        lathe(M_QDS, P0, up, [(0.006, rc + 0.0020), (0.006, rc + 0.0052, 1), (0.018, rc + 0.0052, 1), (0.018, rc + 0.0020)], 48, ring=True, flutes=(2, 1, 0.0006))
        lathe(M_QD, P0 + up * 0.031, up, [(0, 0), (0, rc - 0.003), (0.010, rc - 0.003), (0.010, 0)], 6, poly=True)
        fr = rh + 0.0036

        def ferrule(p, d):
            lathe(M_FERR, p, d, [(0, 0), (0, fr - 0.0010), (0.0015, fr), (0.007, fr), (0.008, fr - 0.0012), (0.010, fr - 0.0012), (0.011, fr), (0.017, fr), (0.018, fr - 0.0012),
                                 (0.020, fr - 0.0012), (0.021, fr), (0.0265, fr), (0.028, fr - 0.0010), (0.028, 0)], 32)
        ferrule(P0 + up * 0.041, up)
        yv = yh - rp - Lp['valve_drop']                         # the hose's upper end
        y0_, y1_ = yt + 0.066, yv
        path = [Vector((cx, y0_, cz)), Vector((cx, y0_ + 0.03, cz))]
        for q in range(1, 20):
            tq = q / 20.0
            path.append(Vector((cx, y0_ + 0.03 + (y1_ - y0_ - 0.06) * tq, cz + (zp - cz) * (0.5 - 0.5 * cos(pi * tq)))))
        path += [Vector((cx, y1_ - 0.03, zp)), Vector((cx, y1_, zp))]
        tube(M_BRAID, path, rh, 32)
        dn = Vector((0, -1, 0))
        Pv = Vector((cx, yh - rp + 0.0075, zp))                 # inside the pipe: the branch's rim is inside it all round
        ferrule(Vector((cx, yv + 0.003, zp)) + up * 0.0, up)
        d0 = 0.0075
        lathe(M_VALVE, Pv, dn, [(0, 0), (0, 0.0170), (d0 + 0.012, 0.0170), (d0 + 0.014, 0.0200), (d0 + 0.020, 0.0200), (d0 + 0.022, 0.0150), (d0 + 0.028, 0.0150),
                                (d0 + 0.032, 0.0235), (d0 + 0.060, 0.0235), (d0 + 0.064, 0.0150), (d0 + 0.070, 0.0150), (d0 + 0.072, 0.0200), (d0 + 0.078, 0.0200),
                                (d0 + 0.080, 0.0150), (Lp['valve_drop'] - 0.026, 0.0150), (Lp['valve_drop'] - 0.026, 0)], 32)
        # the valve's stem and lever, toward the rear: the lever lies along the flow (open), a dark grip on its end
        yb_ = yh - rp - 0.042
        back = Vector((0, 0, -1))
        Ps = Vector((cx, yb_, zp - 0.0225))
        lathe(M_VALVE, Ps, back, [(0, 0), (0, 0.0090), (0.008, 0.0090), (0.008, 0.0060), (0.016, 0.0060), (0.016, 0)])
        hexhead(M_SCREW, Ps + back * 0.0195, back, 0.0050, 0.0035)
        A = FX((0, 0, 0))
        box(M_VALVE, A, cx - 0.008, cx + 0.008, yb_ - 0.095, yb_ + 0.010, zp - 0.0225 - 0.0195, zp - 0.0225 - 0.0165, bev=0.0010)
        box(M_LEVER, A, cx - 0.0095, cx + 0.0095, yb_ - 0.098, yb_ - 0.045, zp - 0.0225 - 0.0210, zp - 0.0225 - 0.0150, bev=0.0015)
    for k, (nm, zp) in enumerate((('supply', zpipe[0]), ('return', zpipe[1]))):
        piece(f'loop pipe {nm}', 'frame', f'the row\'s {nm} pipe overhead: stainless pipe with domed ends, two grooved couplings',
              covers=[], seat=f'loop drop {k}', chosen={'representative': 'the row loop is not in the site\'s rack scene; its place, size and length are chosen: as long as the busway, '
                                                                        f'{r5(yh - cs[0]["top"])} m over the couplers', 'pipe_r': rp, 'centre_y': r5(yh), 'centre_z': r5(zp)},
              measured={'busway_x': r5v((x0, x1))}, layers='as the manifolds (heat)')
        Ln = x1 - x0
        lathe(M_PIPE, (x0, yh, zp), (1, 0, 0), [(0, 0), (0.002, rp * 0.36), (0.008, rp * 0.70), (0.018, rp * 0.92), (0.030, rp), (Ln - 0.030, rp), (Ln - 0.018, rp * 0.92),
                                               (Ln - 0.008, rp * 0.70), (Ln - 0.002, rp * 0.36), (Ln, 0)], 48)
        for xq in (x0 + Ln * 0.30, x0 + Ln * 0.86):
            lathe(M_VALVE, (xq - 0.024, yh, zp), (1, 0, 0), [(0, rp), (0, rp + 0.0050), (0.004, rp + 0.0075), (0.044, rp + 0.0075), (0.048, rp + 0.0050), (0.048, rp)], 48, ring=True)
            for sg in (-1.0, 1.0):
                box(M_VALVE, FX((0, 0, 0)), xq - 0.017, xq + 0.017, yh + sg * (rp + 0.004), yh + sg * (rp + 0.021), zp - 0.010, zp + 0.010, bev=0.002)
                lathe(M_SCREW, (xq - 0.021, yh + sg * (rp + 0.013), zp), (1, 0, 0), [(0, 0), (0, 0.0048), (0.004, 0.0048), (0.004, 0.0030), (0.038, 0.0030), (0.038, 0.0048), (0.042, 0.0048), (0.042, 0)], 6, poly=True)
    zs = sorted(zpipe.values())
    sh_ = Lp['strut']
    for q, hx in enumerate(Lp['hanger_x']):
        if not (x0 + 0.1 < hx < x1 - 0.1):
            continue
        piece(f'loop hanger {q}', 'frame', 'a trapeze hanger under the two row pipes: strut channel, two threaded rods with nuts and washers, a U-bolt over each pipe',
              covers=[], seat='loop pipe supply', chosen={'x': hx, 'rods_reach_y': r5(rod_top), 'representative': 'chosen: the site hangs its busway the same way'},
              measured={'site_rod_top_y': r5(rod_top)}, layers='as the manifolds (heat)')
        A = FX((0, 0, 0))
        ys1 = yh - rp
        za, zb_ = zs[0] - Lp['rod_z_out'] - 0.022, zs[1] + Lp['rod_z_out'] + 0.022
        plate(M_STRUT, Frame((hx, ys1 - sh_, 0), (1, 0, 0), (0, 1, 0)), [(-sh_ / 2, 0), (sh_ / 2, 0), (sh_ / 2, sh_), (sh_ / 2 - 0.0025, sh_), (sh_ / 2 - 0.0025, 0.0025),
                                                                      (-sh_ / 2 + 0.0025, 0.0025), (-sh_ / 2 + 0.0025, sh_), (-sh_ / 2, sh_)], za, zb_)
        for zr in (zs[0] - Lp['rod_z_out'], zs[1] + Lp['rod_z_out']):
            lathe(M_ROD, (hx, ys1 - sh_ - 0.016, zr), (0, 1, 0), [(0, 0), (0, Lp['rod_r']), (rod_top - (ys1 - sh_ - 0.016), Lp['rod_r']), (rod_top - (ys1 - sh_ - 0.016), 0)], 24)
            plate(M_STRUT, FY((0, ys1 - 0.0001, 0)), rrect(zr - 0.019, zr + 0.019, hx - 0.019, hx + 0.019, 0.003), 0.0, 0.0050, bev=0.0006)        # square washer over the channel
            hexhead(M_SCREW, (hx, ys1 + 0.0049, zr), (0, 1, 0), 0.0092, 0.0080)
            hexhead(M_SCREW, (hx, ys1 - sh_, zr), (0, -1, 0), 0.0092, 0.0080)
        for zp in zs:                                           # a U-bolt over each pipe, its legs through a saddle plate on the channel
            Rb = rp + 0.0042
            path = [Vector((hx, ys1 + 0.0005, zp - Rb))] + arc((hx, yh, zp), (0, 0, -1), (0, 1, 0), Rb, 0, 180, 16) + [Vector((hx, ys1 + 0.0005, zp + Rb))]
            tube(M_STRUT, path, 0.0040, 24)
            for zl in (zp - Rb, zp + Rb):
                hexhead(M_SCREW, (hx, ys1 - 0.0002, zl), (0, 1, 0), 0.0068, 0.0055)


if want('loop'):
    measure_couplers()
    build_loop()
    for c in COUPLERS:
        print(f'{TAGP}_MEASURED roof coupler {c["i"]}: centre x {r5(c["x"])} z {r5(c["z"])} r {r5(c["r"])} top y {r5(c["top"])}, hose r {r5(c["hose_r"])}, roof y {r5(c["roof_y"])}, '
              f'busway x {r5v(c["busway_x"])}, rods reach y {c["rod_top"]}, nothing over it: {c["clear_above"]}')


# ---------------------------------------------------------------------------------------------------------------------
# 4. the side cover: a seam with rolled edges, two slotted vent panels, more quarter-turn fasteners, a lock, a rating plate
# ---------------------------------------------------------------------------------------------------------------------
SIDE = dict(vent_h=0.150, vent_sheet=0.0014, slot=(0.056, 0.0050), slot_pitch=(0.068, 0.0105), seam_y_frac=0.5)
COVER = {}


def measure_cover():
    """The closed side's cover: the outer face of its skin, the stiffeners and shoulders that stand on it, the fasteners."""
    for sgn in (-1.0, 1.0):
        sel = tri_sel(mats=['Hero bead blasted titanium']) & ((RLO[:, 0] * sgn) > 0.29) & (RHI[:, 1] - RLO[:, 1] > 0.0)
        isl = [q for q in islands(sel) if q[1][1] - q[0][1] > 1.2]
        if not isl:
            continue
        skin = max(isl, key=lambda q: (q[1][2] - q[0][2]))
        if skin[1][2] - skin[0][2] < 0.5:
            continue
        xf = float(skin[1][0] if sgn > 0 else skin[0][0])
        ribs = [(float(q[0][2]), float(q[1][2]), float(q[0][1]), float(q[1][1]), float(abs(q[0][0] if sgn < 0 else q[1][0]) - abs(xf))) for q in isl if q is not skin]
        sh = islands(tri_sel(mats=['Hero graphite ceramic']) & ((RLO[:, 0] * sgn) > 0.29))
        fa = islands(tri_sel(mats=['Hero polished edge']) & ((RLO[:, 0] * sgn) > 0.29))
        COVER.update({'sgn': sgn, 'x_face': xf, 'y': (float(skin[0][1]), float(skin[1][1])), 'z': (float(skin[0][2]), float(skin[1][2])),
                      'ribs': sorted(ribs), 'shoulders': sorted((float(q[0][2]), float(q[1][2])) for q in sh),
                      'fasteners': [(float(q[0][2] + q[1][2]) / 2, float(q[0][1] + q[1][1]) / 2, float(q[1][2] - q[0][2]) / 2, float(max(abs(q[0][0]), abs(q[1][0])) - abs(xf))) for q in fa],
                      'group': [RGRPS[int(np.bincount(RTG[skin[2]]).argmax())]]})      # the group that holds the skin (a face of the inner panel touches it)
        return


def quarter_turn(F, a, b, c, r):
    """A quarter-turn fastener head on a cup washer, a driver slot across it."""
    lathe(M_SKINF, F.p(a, b, c - 0.0001), F.w, [(0, 0), (0, r * 1.35), (0.0012, r * 1.35), (0.0020, r), (0.0048, r), (0.0056, r * 0.86), (0.0056, r * 0.30), (0.0040, r * 0.26), (0.0040, 0)], 32)
    box(M_SKINV, F.at(a, b, 0).turned(35), -r * 0.78, r * 0.78, -r * 0.11, r * 0.11, c + 0.0040, c + 0.0057, bev=0)


def build_cover():
    if not COVER:
        return
    Sd = SIDE
    sgn, xf = COVER['sgn'], COVER['x_face']
    y0, y1 = COVER['y']
    S_ = Frame((xf, 0, 0), (0, 0, -sgn), (0, 1, 0))             # a = z (left side) or -z, b = y, c out of the cover
    az = lambda z: -sgn * z
    ribs = sorted((min(az(r[0]), az(r[1])), max(az(r[0]), az(r[1])), r[2], r[3], r[4]) for r in COVER['ribs'])
    sho = sorted((min(az(s[0]), az(s[1])), max(az(s[0]), az(s[1]))) for s in COVER['shoulders'])
    a_lo = sho[0][1] if sho else az(COVER['z'][0]) + 0.02
    a_hi = sho[-1][0] if len(sho) > 1 else -a_lo
    rib_out = max([r[4] for r in ribs] + [0.009])
    # the bays between shoulders and stiffeners
    edges = [a_lo] + [v for r in ribs for v in (r[0], r[1])] + [a_hi]
    bays = [(edges[i], edges[i + 1]) for i in range(0, len(edges), 2)]
    wide = max(bays, key=lambda q: q[1] - q[0])
    rib_y = (min([r[2] for r in ribs] + [y0 + 0.15]), max([r[3] for r in ribs] + [y1 - 0.15]))
    stand = [{'what': 'the side cover\'s plain skin between its stiffeners', 'lo': r5v((min(xf, xf + sgn * 0.001), y0, COVER['z'][0])), 'hi': r5v((max(xf, xf + sgn * 0.001), y1, COVER['z'][1]))}]
    piece('side cover dress', COVER['group'][0] if len(COVER['group']) == 1 else 'frame',
          'on the side cover: a mid-height seam with rolled edges, a slotted vent panel low and high in the middle bay (real slots over a dark back), '
          'quarter-turn fasteners along the seam, a lock, a blank rating plate with rivets, an earth stud',
          covers=stand, seat='existing',
          measured={'cover_face_x': r5(xf), 'cover_y': r5v(COVER['y']), 'cover_z': r5v(COVER['z']), 'stiffeners_z': [r5v(r[:2]) for r in COVER['ribs']],
                    'shoulders_z': [r5v(s) for s in COVER['shoulders']], 'site_fasteners': len(COVER['fasteners']), 'cover_group': COVER['group']},
          chosen={'representative': 'a generic lift-off side panel; the site gives no pattern', 'vent_slots_mm': [v * 1000 for v in Sd['slot']]},
          layers='all (cabinet)', riders='the cover\'s skin is in the group named here; the rack\'s inner side panel (skin_l) slides out from behind it when the rack is taken apart')
    ys = (y0 + y1) / 2
    # the seam: two rolled edges and the dark line between them, across every bay (they stop at the stiffeners)
    for b0_, b1_ in bays:
        for sg in (-1.0, 1.0):
            box(M_SKIN, S_, b0_ + 0.004, b1_ - 0.004, ys + sg * 0.0012, ys + sg * 0.0080, -0.0001, 0.0022, bev=0.0009)
        box(M_SKINV, S_, b0_ + 0.004, b1_ - 0.004, ys - 0.0012, ys + 0.0012, -0.0001, 0.0004, bev=0)
    # vent panels in the widest bay
    sw, shh = Sd['slot']
    pw, ph = Sd['slot_pitch']
    wa0, wa1 = wide[0] + 0.022, wide[1] - 0.022
    ncol = max(1, int((wa1 - wa0 - 0.024) // pw))
    nrow = max(1, int((Sd['vent_h'] - 0.030) // ph))
    for yb_ in (rib_y[0] + 0.035, rib_y[1] - 0.035 - Sd['vent_h']):
        holes = []
        for i in range(ncol):
            for j in range(nrow):
                ca = (wa0 + wa1) / 2 + (i - (ncol - 1) / 2) * pw
                cb = yb_ + Sd['vent_h'] / 2 + (j - (nrow - 1) / 2) * ph
                holes.append(stadium(ca - sw / 2, ca + sw / 2, cb - shh / 2, cb + shh / 2))
        box(M_SKINV, S_, wa0 + 0.003, wa1 - 0.003, yb_ + 0.003, yb_ + Sd['vent_h'] - 0.003, -0.0001, 0.0004, bev=0)
        plate(M_SKIN, S_, rrect(wa0, wa1, yb_, yb_ + Sd['vent_h'], 0.006), 0.0004, 0.0004 + Sd['vent_sheet'], holes=holes, bev=0.0005)
        for a in (wa0 + 0.008, (wa0 + wa1) / 2, wa1 - 0.008):
            for b in (yb_ + 0.008, yb_ + Sd['vent_h'] - 0.008):
                screw(S_, a, b, 0.0004 + Sd['vent_sheet'], r=0.0030, h=0.0015, mat=M_SKINF)
    # quarter-turn fasteners beside the seam, on the outer bays, as large as the site's own at the corners
    fr = (COVER['fasteners'][0][2] * 0.8) if COVER['fasteners'] else 0.008
    fz = sorted({round(abs(f[0]), 4) for f in COVER['fasteners']}) or [abs(a_lo) - 0.03]
    for a in (-fz[-1], fz[-1]):
        for dy in (-0.045, 0.045):
            quarter_turn(S_, a, ys + dy, 0.0, fr)
    # a lock in the middle bay under the upper vent, a rating plate and an earth stud low in the rear bay
    ly = rib_y[1] - 0.035 - Sd['vent_h'] - 0.070
    lathe(M_SKINF, S_.p(0, ly, -0.0001), S_.w, [(0, 0), (0, 0.0150), (0.0015, 0.0150), (0.0030, 0.0120), (0.0070, 0.0120), (0.0080, 0.0105), (0.0080, 0)], 32)
    box(M_SKINV, S_, -0.0012, 0.0012, ly - 0.0055, ly + 0.0055, 0.0078, 0.0082, bev=0)
    rear = min(bays, key=lambda q: q[0] * (1 if sgn < 0 else -1)) if len(bays) > 1 else wide
    rc_ = (rear[0] + rear[1]) / 2
    py = rib_y[0] + 0.10
    plate(M_LABEL, S_, rrect(rc_ - 0.035, rc_ + 0.035, py, py + 0.048, 0.003), -0.0001, 0.0008, bev=0.0002)
    for a in (rc_ - 0.030, rc_ + 0.030):
        for b in (py + 0.005, py + 0.043):
            lathe(M_SKINF, S_.p(a, b, 0.0007), S_.w, [(0, 0), (0, 0.0018), (0.0006, 0.0015), (0.0009, 0)], 24)
    ey = py - 0.045
    lathe(M_SKINF, S_.p(rc_, ey, -0.0001), S_.w, [(0, 0), (0, 0.0090), (0.0015, 0.0090), (0.0015, 0.0040), (0.0120, 0.0040), (0.0125, 0.0034), (0.0125, 0)], 32)
    plate(M_SKINF, S_.at(rc_, ey, 0), [(0.0075 * cos(rad(60 * q_)), 0.0075 * sin(rad(60 * q_))) for q_ in range(6)], 0.0015, 0.0075, holes=[circle(0, 0, 0.0041)], bev=0.0006)


if want('side'):
    measure_cover()
    build_cover()
    if COVER:
        print(f'{TAGP}_MEASURED side cover: face x {r5(COVER["x_face"])}, y {r5v(COVER["y"])}, z {r5v(COVER["z"])}, {len(COVER["ribs"])} stiffeners, {len(COVER["shoulders"])} shoulders, '
              f'{len(COVER["fasteners"])} fasteners, group {COVER["group"]}')


# ---------------------------------------------------------------------------------------------------------------------
# meshes: per GLB one object per material, named as the material; every solid closed and outward-facing
# ---------------------------------------------------------------------------------------------------------------------
def orient(V, F):
    """Triangles of one closed solid, wound outward: faces fanned, made consistent across shared edges, flipped as a
    whole when the volume comes out negative. Returns (triangles, volume) or (None, why)."""
    tris = []
    for f in F:
        for i in range(1, len(f) - 1):
            tris.append([f[0], f[i], f[i + 1]])
    owner = {}
    for ti, t in enumerate(tris):
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            owner.setdefault((min(a, b), max(a, b)), []).append(ti)
    if any(len(v) != 2 for v in owner.values()):
        return None, 'open'
    seen = [False] * len(tris)
    for start in range(len(tris)):
        if seen[start]:
            continue
        seen[start] = True
        todo = [start]
        comp = [start]
        while todo:
            ti = todo.pop()
            t = tris[ti]
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]
                for tj in owner[(min(a, b), max(a, b))]:
                    if tj == ti or seen[tj]:
                        continue
                    u = tris[tj]
                    for q in range(3):                       # the neighbour must run the shared edge the other way
                        if u[q] == a and u[(q + 1) % 3] == b:
                            u[1], u[2] = u[2], u[1]
                            break
                    seen[tj] = True
                    todo.append(tj)
                    comp.append(tj)
        vol = 0.0
        o = Vector(V[tris[comp[0]][0]])
        for ti in comp:
            a, b, c = (Vector(V[i]) - o for i in tris[ti])
            vol += a.dot(b.cross(c)) / 6.0
        if vol < 0:
            for ti in comp:
                tris[ti][1], tris[ti][2] = tris[ti][2], tris[ti][1]
    return tris, None


FILES = sorted({p['file'] for p in PIECES.values()})
KGEO = {f: {} for f in FILES}                                # file -> material -> {'v': [], 't': [], 'piece': []}
PIECE_TRIS = {}
PIECE_GEO = {}                                               # piece -> (vertices, triangles) for the checks
for name, pc in PIECES.items():
    pv, pt, per_mat = [], [], {}
    for mat, V, F in pc['solids']:
        tris, why = orient(V, F)
        if tris is None:
            FAIL.append(f'{name}: a {mat} solid could not be wound ({why})')
            continue
        g = KGEO[pc['file']].setdefault(mat, {'v': [], 't': [], 'n': 0})
        b = g['n']
        g['v'].append(np.array(V, dtype=np.float64))
        g['t'].append(np.array(tris, dtype=np.int64) + b)
        g['n'] += len(V)
        b2 = sum(len(a) for a in pv)
        pv.append(np.array(V, dtype=np.float64))
        pt.append(np.array(tris, dtype=np.int64) + b2)
        per_mat[mat] = per_mat.get(mat, 0) + len(tris)
    PIECE_TRIS[name] = per_mat
    if pv:
        PIECE_GEO[name] = (np.concatenate(pv), np.concatenate(pt))
ZERO = 0
for f in FILES:
    for mat, g in KGEO[f].items():
        g['v'], g['t'] = np.concatenate(g['v']), np.concatenate(g['t'])
        P = g['v'][g['t']]
        ZERO += int((np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) < 1e-13).sum())
if ZERO:
    NOTES.append(f'{ZERO} triangles thinner than 1e-13 m2 (slivers in tessellated caps)')
TOTAL_TRIS = sum(len(g['t']) for f in FILES for g in KGEO[f].values())
if TOTAL_TRIS > BUDGET:
    FAIL.append(f'{TOTAL_TRIS} triangles: over the budget of {BUDGET}')
for pcn, what, r, n in ROUNDS:
    need = 24 if r <= 0.0075 else 32
    if r > 0.0004 and n < need and 'corner' not in what:
        FAIL.append(f'{pcn}: {what} of radius {r} has {n} sides, {need} wanted')

MATS = {}


def make_material(name, look=None, cull=False):
    key = (name, cull)
    if key in MATS:
        return MATS[key]
    col, metal, rough = (look or MATERIALS[name])[:3]
    glow = MATERIALS[name][4] if look is None else None
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (*col, 1.0)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = rough
    if glow:
        bs.inputs['Emission Color'].default_value = (*glow, 1.0)
        bs.inputs['Emission Strength'].default_value = 4.0
    m.use_backface_culling = True
    if cull:                                                 # back faces are not drawn, as in the app: for the stills only
        outn = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        geo, tr, mix = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(geo.outputs['Backfacing'], mix.inputs[0])
        nt.links.new(bs.outputs[0], mix.inputs[1])
        nt.links.new(tr.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], outn.inputs['Surface'])
    MATS[key] = m
    return m


def mesh_object(name, V, T, mat, sharp_deg=None, uv=False):
    """A mesh object from site-frame vertices and triangles (site (x, y, z) is Blender (x, -z, y))."""
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', np.stack([V[:, 0], -V[:, 2], V[:, 1]], axis=1).ravel())
    me.loops.add(len(T) * 3)
    me.loops.foreach_set('vertex_index', T.ravel().astype(np.int32))
    me.polygons.add(len(T))
    me.polygons.foreach_set('loop_start', np.arange(0, len(T) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(len(T), 3, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(T), dtype=bool))
    me.update()
    if uv:
        B = np.stack([V[:, 0], -V[:, 2], V[:, 1]], axis=1)[T]
        nrm = np.abs(np.cross(B[:, 1] - B[:, 0], B[:, 2] - B[:, 0]))
        ax = nrm.argmax(axis=1)
        ia, ib = np.array([1, 0, 0])[ax], np.array([2, 2, 1])[ax]
        rows = np.arange(len(T))[:, None]
        uvs = np.stack([B[rows, np.arange(3)[None, :], ia[:, None]], B[rows, np.arange(3)[None, :], ib[:, None]]], axis=2) * 10.0
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', uvs.reshape(-1).astype(np.float32))
    if sharp_deg:
        me.set_sharp_from_angle(angle=rad(sharp_deg))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    return o


GLB = {f: OUT / f'rack-parts-{f}-{VARIANT}.glb' for f in FILES}
GLB_NEW = {f: OUT / f'_new-rack-parts-{f}-{TAG}.glb' for f in FILES}
GLB_FAILED = {f: OUT / f'_failed-rack-parts-{f}-{TAG}.glb' for f in FILES}
KIT_OBJS = {f: [] for f in FILES}
OUT.mkdir(parents=True, exist_ok=True)
for f in FILES:
    for mat in MATERIALS:
        if mat not in KGEO[f]:
            continue
        g = KGEO[f][mat]
        o = mesh_object(mat, g['v'], g['t'], make_material(mat), sharp_deg=30.5, uv=True)
        wn = o.modifiers.new('hd_wn', 'WEIGHTED_NORMAL')
        wn.keep_sharp = True
        wn.weight = 50
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=wn.name)
        o.select_set(False)
        KIT_OBJS[f].append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in KIT_OBJS[f]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(GLB_NEW[f]), export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_materials='EXPORT', export_extras=False)
    bpy.ops.object.select_all(action='DESELECT')
    for o in KIT_OBJS[f]:                                    # another file's objects carry the same material names
        o.name = f'{f} | {o.name}'
        o.data.name = o.name


def glb_stats(path):
    js = glb_json(path)
    mats = [m['name'] for m in js.get('materials', [])]
    per, lo, hi, names = {}, [1e9] * 3, [-1e9] * 3, []
    for node in js['nodes']:
        if 'mesh' not in node:
            continue
        if any(k in node for k in ('translation', 'rotation', 'scale', 'matrix')):
            raise RuntimeError(f'node {node["name"]} carries a transform')
        mesh = js['meshes'][node['mesh']]
        names.append((node['name'], mesh['name']))
        for prim in mesh['primitives']:
            acc = js['accessors'][prim['attributes']['POSITION']]
            for k in range(3):
                lo[k], hi[k] = min(lo[k], acc['min'][k]), max(hi[k], acc['max'][k])
            per[mats[prim['material']]] = per.get(mats[prim['material']], 0) + js['accessors'][prim['indices']]['count'] // 3
    return {'triangles': sum(per.values()), 'per_material': per, 'bounds_min': [r5(v) for v in lo], 'bounds_max': [r5(v) for v in hi], 'names': names}


STATS = {}
for f in FILES:
    STATS[f] = glb_stats(GLB_NEW[f])
    for node, mesh in STATS[f]['names']:
        if node not in MATERIALS or len([1 for n_, _m in STATS[f]['names'] if n_ == node]) != 1:
            FAIL.append(f'{GLB_NEW[f].name}: mesh object "{node}" is not named exactly as one material')
    # the file holds the site's numbers, +Y up: its bounds must be the built geometry's bounds
    lo = np.min([KGEO[f][m]['v'].min(axis=0) for m in KGEO[f]], axis=0)
    hi = np.max([KGEO[f][m]['v'].max(axis=0) for m in KGEO[f]], axis=0)
    if np.abs(np.array(STATS[f]['bounds_min']) - lo).max() > 2e-5 or np.abs(np.array(STATS[f]['bounds_max']) - hi).max() > 2e-5:
        FAIL.append(f'{GLB_NEW[f].name}: the file\'s bounds {STATS[f]["bounds_min"]} to {STATS[f]["bounds_max"]} are not the built geometry\'s {r5v(lo)} to {r5v(hi)} (frame or units)')

CHECKS = {'pieces': {}}


# ---------------------------------------------------------------------------------------------------------------------
# checks against the existing rack: nothing passes through it, nothing floats, assembled and on the way apart
# ---------------------------------------------------------------------------------------------------------------------
def bvh(V, T):
    return BVHTree.FromPolygons([Vector(p) for p in V], [tuple(int(i) for i in t) for t in T], epsilon=0.0)


def tri_normals(P):
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-30)[:, None]


def crossings(KV, KT, EV, ET):
    """Pairs of triangles (kit, existing) that cross, each with how deep it goes: the lesser of how far the kit
    triangle reaches behind the existing face and how far the existing triangle reaches behind the kit face."""
    if not len(KT) or not len(ET):
        return []
    pairs = bvh(KV, KT).overlap(bvh(EV, ET))
    if not pairs:
        return []
    ki, ei = np.array([p[0] for p in pairs]), np.array([p[1] for p in pairs])
    KP, EP = KV[KT[ki]], EV[ET[ei]]
    kn, en = tri_normals(KP), tri_normals(EP)
    d1 = np.maximum(0.0, -((KP - EP[:, :1, :]) * en[:, None, :]).sum(axis=2)).max(axis=1)
    d2 = np.maximum(0.0, -((EP - KP[:, :1, :]) * kn[:, None, :]).sum(axis=2)).max(axis=1)
    return list(zip(ki.tolist(), ei.tolist(), np.minimum(d1, d2).tolist()))


def in_boxes(P, boxes):
    """Per triangle (corners P): does it lie wholly inside one of the boxes?"""
    m = np.zeros(len(P), dtype=bool)
    for lo, hi in boxes:
        m |= ((P >= np.array(lo)[None, None, :]) & (P <= np.array(hi)[None, None, :])).all(axis=(1, 2))
    return m


SAME = {f: np.isin(RTG, [i for i, g in enumerate(RGRPS) if moves_like(g, f)]) for f in FILES}      # existing triangles that move as each file does
if CHECK:
    worst = 0.0
    for name, pc in PIECES.items():
        if name not in PIECE_GEO:
            continue
        KV, KT = PIECE_GEO[name]
        lo, hi = KV.min(axis=0), KV.max(axis=0)
        rec = CHECKS['pieces'].setdefault(name, {})
        # 1. through existing geometry, assembled (everything existing, whatever its group)
        near = np.nonzero(tri_sel(lo, hi))[0]
        hits, deepest, entered = {}, 0.0, 0
        if len(near):
            used, inv = np.unique(RT[near], return_inverse=True)
            EV, ET = RV[used], inv.reshape(-1, 3)
            allowed = in_boxes(EV[ET], pc['may_enter'])
            for ki, ei, dep in crossings(KV, KT, EV, ET):
                if allowed[ei]:
                    entered += 1
                    continue
                deepest = max(deepest, dep)
                if dep > TOL:
                    key = f'{RGRPS[RTG[near[ei]]]} | {RMATS[RTM[near[ei]]]}'
                    hits[key] = hits.get(key, 0) + 1
        rec['existing_triangles_near'] = int(len(near))
        rec['deepest_into_existing_mm'] = round(deepest * 1000, 3)
        if entered:
            rec['crossings_with_its_own_stand_in'] = entered
        worst = max(worst, deepest)
        if hits:
            FAIL.append(f'{name}: passes through existing geometry by more than {TOL * 1000} mm: {hits}')
        # 2. carried: touches (0.3 mm) or crosses what carries it
        if pc['seat'] == 'existing':
            m = tri_sel(lo - 0.001, hi + 0.001) & SAME[pc['file']]
            ids = np.nonzero(m)[0]
            dist = None
            if len(ids):
                used, inv = np.unique(RT[ids], return_inverse=True)
                tree = bvh(RV[used], inv.reshape(-1, 3))
                dist = min((tree.find_nearest(Vector(p))[3] or 9.0) for p in KV)
            rec['gap_to_what_carries_it_mm'] = None if dist is None else round(dist * 1000, 3)
            if dist is None or dist > TOL + 5e-5:
                FAIL.append(f'{name}: floats: {"no existing geometry of its own take-apart side is near" if dist is None else f"{round(dist * 1000, 3)} mm from the nearest existing geometry that moves as it does"}')
        else:
            if pc['seat'] not in PIECE_GEO:
                FAIL.append(f'{name}: is carried by "{pc["seat"]}", which was not built')
            else:
                SV, ST = PIECE_GEO[pc['seat']]
                tree = bvh(SV, ST)
                dist = min((tree.find_nearest(Vector(p))[3] or 9.0) for p in KV)
                if dist > TOL + 5e-5 and bvh(KV, KT).overlap(tree):
                    dist = 0.0
                rec['gap_to_what_carries_it_mm'] = round(dist * 1000, 3)
                if dist > TOL + 5e-5:
                    FAIL.append(f'{name}: floats: {round(dist * 1000, 3)} mm from "{pc["seat"]}", which should carry it')
                if PIECES[pc['seat']]['file'] != pc['file']:
                    FAIL.append(f'{name}: is carried by "{pc["seat"]}", which is in another take-apart file')
    CHECKS['deepest_into_existing_mm'] = round(worst * 1000, 3)
    # 3. on the way apart: every file against what does not move as it does, at eight steps
    CHECKS['take_apart'] = {}
    for f in FILES:
        KV = np.concatenate([PIECE_GEO[n][0] for n, pc in PIECES.items() if pc['file'] == f and n in PIECE_GEO])
        off, parts = 0, []
        for n, pc in PIECES.items():
            if pc['file'] == f and n in PIECE_GEO:
                parts.append(PIECE_GEO[n][1] + off)
                off += len(PIECE_GEO[n][0])
        KT = np.concatenate(parts)
        enter = [b for pc in PIECES.values() if pc['file'] == f for b in pc['may_enter']]
        res = {'steps': 8, 'crossings_over_0.3_mm': {}, 'enclosed_stand_in_that_leaves': {}}
        for g in RGRPS:
            if moves_like(g, f):
                continue
            mk, mg = np.array(MOVES.get(f, (0, 0, 0)), dtype=np.float64), np.array(MOVES.get(g, (0, 0, 0)), dtype=np.float64)
            rel = mk - mg                                      # the kit's travel seen from that group
            lo, hi = KV.min(axis=0), KV.max(axis=0)
            ids = np.nonzero(tri_sel(np.minimum(lo, lo + rel), np.maximum(hi, hi + rel), groups=[g]))[0]
            if not len(ids):
                continue
            used, inv = np.unique(RT[ids], return_inverse=True)
            EV, ET = RV[used], inv.reshape(-1, 3)
            own = in_boxes(EV[ET], enter)
            etree = bvh(EV, ET)
            bad, left = 0, set()
            for step in range(1, 9):
                KS = KV + rel * (step / 8.0)
                pairs = bvh(KS, KT).overlap(etree)
                if not pairs:
                    continue
                ki, ei = np.array([p[0] for p in pairs]), np.array([p[1] for p in pairs])
                KP, EP = KS[KT[ki]], EV[ET[ei]]
                kn, en = tri_normals(KP), tri_normals(EP)
                d1 = np.maximum(0.0, -((KP - EP[:, :1, :]) * en[:, None, :]).sum(axis=2)).max(axis=1)
                d2 = np.maximum(0.0, -((EP - KP[:, :1, :]) * kn[:, None, :]).sum(axis=2)).max(axis=1)
                deep = np.minimum(d1, d2) > TOL
                left.update(ei[deep & own[ei]].tolist())
                bad += int((deep & ~own[ei]).sum())
            if bad:
                res['crossings_over_0.3_mm'][g] = bad
                FAIL.append(f'rack-parts-{f}: on the way apart its pieces cross {bad} triangle pairs of group "{g}"')
            if left:
                res['enclosed_stand_in_that_leaves'][g] = len(left)
                NOTES.append(f'take-apart: {len(left)} triangles of the site\'s detail in group "{g}" are enclosed by a kit piece in file "{f}" and pass through it when the rack is taken apart '
                             f'(the site moves that detail; the enclosure moves as group "{f}")')
        CHECKS['take_apart'][f] = res
    CHECKS['round_parts'] = {'features': len(ROUNDS), 'fewest_sides': min((n for _p, w, r, n in ROUNDS if 'corner' not in w and r > 0.0004), default=None)}
else:
    NOTES.append('check=0: the checks against the existing rack were not run')


# ---------------------------------------------------------------------------------------------------------------------
# kit-<variant>.json and the GLBs' final names (a build that fails a check keeps the delivered files as they were)
# ---------------------------------------------------------------------------------------------------------------------
def kit_record():
    pieces = {}
    for name, pc in PIECES.items():
        V = PIECE_GEO[name][0] if name in PIECE_GEO else np.zeros((1, 3))
        pieces[name] = {
            'what': pc['what'], 'take_apart_group': pc['file'], 'file': GLB[pc['file']].name,
            'covers': pc['covers'], 'carried_by': pc['seat'],
            'triangles': int(sum(PIECE_TRIS[name].values())), 'triangles_per_material': PIECE_TRIS[name],
            'bounds_min': r5v(V.min(axis=0)), 'bounds_max': r5v(V.max(axis=0)),
            'measured': pc['measured'], 'chosen': pc['chosen'],
        }
        if pc['layers']:
            pieces[name]['show_on_layers'] = pc['layers']
        if pc['riders']:
            pieces[name]['riders'] = pc['riders']
        if name in CHECKS.get('pieces', {}):
            pieces[name]['checks'] = CHECKS['pieces'][name]
    used = sorted({m for f in FILES for m in KGEO[f]}, key=list(MATERIALS).index)
    return {
        'variant': VARIANT, 'checked_against': ACCEL, 'written': '12/25/2026' if 'site' in OPTS else '12/09/2026', 'script': 'tools/blender/rack-parts-kit.py' if 'site' in OPTS else 'Tools/blender_hd/rack_parts_kit_hd.py',
        'frame': 'metres, the site frame (x right, y up, z toward the viewer of the rack\'s front); the GLBs are +Y up and hold these numbers: place each at the rack\'s root, no offset',
        'source': SOURCE, 'take_apart_moves_m': {f: list(MOVES.get(f, (0, 0, 0))) for f in FILES},
        'files': {GLB[f].name: {'take_apart_group': f, 'triangles': STATS[f]['triangles'], 'triangles_per_material': STATS[f]['per_material'],
                                'bounds_min': STATS[f]['bounds_min'], 'bounds_max': STATS[f]['bounds_max']} for f in FILES},
        'triangles': TOTAL_TRIS, 'budget': BUDGET,
        'materials': {m: {'base_color_linear': list(MATERIALS[m][0]), 'metallic': MATERIALS[m][1], 'roughness': MATERIALS[m][2], 'finish': MATERIALS[m][3],
                          'emissive_linear': list(MATERIALS[m][4]) if MATERIALS[m][4] else None, 'is': MATERIALS[m][5]} for m in used},
        'chosen_dimensions_m': {'shelf': dict(SHELF), 'tap_off': dict(TAP), 'loop': {k: (list(v) if isinstance(v, tuple) else v) for k, v in LOOP.items()}, 'side_cover': {k: (list(v) if isinstance(v, tuple) else v) for k, v in SIDE.items()}},
        'checks': {k: v for k, v in CHECKS.items() if k != 'pieces'},
        'notes': NOTES, 'failures': FAIL,
        'pieces': pieces,
    }


KIT_JSON = OUT / (f'kit-{VARIANT}.json' if ACCEL == DEFAULT_ACCEL else f'kit-{TAG}.json')
if FAIL:
    for f in FILES:
        os.replace(GLB_NEW[f], GLB_FAILED[f])
    (OUT / f'kit-{TAG}.failed.json').write_text(json.dumps(kit_record(), indent=1), encoding='utf-8')
    for msg in FAIL[:60]:
        print(f'{TAGP}_FAIL ' + msg)
    print(f'{TAGP}_FAIL {len(FAIL)} failures; the rejected builds are _failed-rack-parts-*-{TAG}.glb with kit-{TAG}.failed.json; delivered files in {OUT.as_posix()} are left as they were')
else:
    for f in FILES:
        if ACCEL == DEFAULT_ACCEL:
            os.replace(GLB_NEW[f], GLB[f])
        else:                                                # a cross-check against the sister rack: the bytes are compared, nothing is replaced
            ref = DEFAULT_OUT / GLB[f].name
            same = ref.exists() and hashlib.sha256(ref.read_bytes()).hexdigest() == hashlib.sha256(GLB_NEW[f].read_bytes()).hexdigest()
            NOTES.append(f'{GLB[f].name} built against {ACCEL} is {"byte for byte the delivered file" if same else "NOT the delivered file"} ({ref.as_posix()})')
    KIT_JSON.write_text(json.dumps(kit_record(), indent=1), encoding='utf-8')
    for msg in NOTES:
        print(f'{TAGP}_NOTE ' + msg)
    print(f'{TAGP}_DONE ' + json.dumps({GLB[f].name: {'triangles': STATS[f]['triangles'], 'bounds_min': STATS[f]['bounds_min'], 'bounds_max': STATS[f]['bounds_max']} for f in FILES}))

# ---------------------------------------------------------------------------------------------------------------------
# previews: the kit with the whole rack, in the rack's own colours, before and after
# ---------------------------------------------------------------------------------------------------------------------
if PREVIEW:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    sc = bpy.context.scene
    back = []
    for gi, g in enumerate(RGRPS):
        for mi, mname in enumerate(RMATS):
            sel = (RTG == gi) & (RTM == mi)
            if not sel.any():
                continue
            t = RT[sel]
            used = np.unique(t)
            remap = -np.ones(len(RV), dtype=np.int64)
            remap[used] = np.arange(len(used))
            lk = RACK['look'][mi]
            o = mesh_object(f'{g} | {mname}', RV[used], remap[t], make_material(f'rack {mname}', ([float(c) for c in lk[:3]], float(lk[3]), float(lk[4])), cull=True))
            o['grp'] = g
            back.append(o)

    def b(p):
        return Vector((p[0], -p[2], p[1]))

    def pose(apart, kit=True):
        for o in back:
            mv = MOVES.get(o['grp'], (0, 0, 0)) if apart else (0, 0, 0)
            o.location = b(mv)
        for f in FILES:
            mv = MOVES.get(f, (0, 0, 0)) if apart else (0, 0, 0)
            for o in KIT_OBJS[f]:
                o.location = b(mv)
                o.hide_render = not kit

    sc.render.engine = 'CYCLES'
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.transparent_max_bounces = 48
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
            print(f'{TAGP}_PREVIEW gpu not used:', e)
    sc.render.resolution_x, sc.render.resolution_y = WIDTH, WIDTH * 9 // 16
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.56, 0.58, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.30
    sc.world = world
    sc.view_settings.view_transform = 'AgX'

    def light(loc, tgt, energy, size):
        L = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
        L.data.energy, L.data.size = energy, size
        L.location = b(loc)
        L.rotation_euler = (b(tgt) - b(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(L)
        return L
    light((1.8, 3.2, 2.6), (0, 1.2, 0.3), 300.0, 2.0)
    light((-1.8, 2.6, 2.2), (0, 1.0, 0.3), 160.0, 2.0)
    light((1.2, 2.2, -2.4), (0, 1.1, -0.4), 220.0, 2.0)
    light((-1.6, 4.3, -1.0), (0, 2.9, 0), 60.0, 1.6)
    light((-2.6, 1.6, 0.4), (-0.3, 1.2, 0), 140.0, 2.0)
    fill = light((0, 0, 0), (0, 0, 1), 1.0, 0.3)             # a work light beside the camera
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start, cam.data.clip_end = 0.01, 60.0

    def take(sh, path):
        loc, tgt = sh['loc'], sh['tgt']
        cam.location = b(loc)
        cam.rotation_euler = (b(tgt) - b(loc)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.sensor_fit = 'VERTICAL'
        cam.data.angle_y = rad(sh.get('fov', 30))
        d = (Vector(tgt) - Vector(loc)).length
        fill.location = b((loc[0], loc[1] + 0.05 * d, loc[2]))
        fill.rotation_euler = (b(tgt) - fill.location).to_track_quat('-Z', 'Y').to_euler()
        fill.data.energy = sh.get('fill', 5.0) * d * d
        sc.view_settings.exposure = sh.get('exposure', 0.0)
        sc.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        print(f'{TAGP}_PREVIEW', pathlib.Path(path).as_posix())

    SHOTS = {}
    side_car = ROOT / f'Bundle/levels/3-rack-{ACCEL}/sidecar.json'
    app = {}
    if side_car.exists():
        sj = json.loads(side_car.read_text(encoding='utf-8'))
        app['level'] = (sj['camera']['pos'], sj['camera']['target'])
        for layer in sj.get('hotspots', {}).values():
            for pid, hs in layer.items():
                app.setdefault(pid, (hs['view']['pos'], hs['view']['target']))
    if 'level' in app:
        SHOTS['level'] = dict(loc=app['level'][0], tgt=app['level'][1], fov=35, fill=0.6)
    if SHELVES:
        low, high = [sh for sh in SHELVES if sh['y'][0] < 1.0], [sh for sh in SHELVES if sh['y'][0] >= 1.0]
        zf = SHELVES[0]['z_front']
        for nm, grp_ in (('shelves_low', low), ('shelves_high', high)):
            if grp_:
                ym = (min(sh['free_y'][0] for sh in grp_) + max(sh['free_y'][1] for sh in grp_)) / 2
                SHOTS[nm] = dict(loc=(0.40, ym + 0.14, zf + 0.78), tgt=(0.0, ym, zf), fov=24)
        if 'shelves' in app:
            SHOTS['shelves_app'] = dict(loc=app['shelves'][0], tgt=app['shelves'][1], fov=35)
        sh = SHELVES[0]
        xm = (sh['x'][0] + sh['x'][1]) / 2 + 0.035
        ym = (sh['free_y'][0] + sh['free_y'][1]) / 2
        SHOTS['module_close'] = dict(loc=(xm + 0.09, ym + 0.05, zf + 0.26), tgt=(xm, ym, zf), fov=30, fill=3.0)
        SHOTS['controller_close'] = dict(loc=(sh['x'][0] + 0.11, ym + 0.03, zf + 0.20), tgt=(sh['x'][0] + 0.035, ym + 0.01, zf), fov=30, fill=3.0)
        mv = MOVES.get(sh['group'], (0, 0, 0))
        SHOTS['shelves_apart'] = dict(loc=(0.95 + mv[0], ym + 0.45 + mv[1], zf + 0.95 + mv[2]), tgt=(mv[0] * 0.5, ym + mv[1], zf + mv[2] * 0.6), fov=30, apart=True)
    if TAPS:
        if 'feed' in app:
            SHOTS['feed_app'] = dict(exposure=-1.0, loc=app['feed'][0], tgt=app['feed'][1], fov=35)
        tb = max(TAPS, key=lambda t_: t_['hi'][2])
        c = (tb['lo'] + tb['hi']) / 2
        SHOTS['tap_close'] = dict(exposure=-1.0, loc=(c[0] + 0.50, c[1] + 0.04, tb['hi'][2] + 0.62), tgt=(c[0], c[1] + 0.02, tb['hi'][2]), fov=30)
        SHOTS['tap_door'] = dict(exposure=-1.0, loc=(c[0] - 0.14, c[1] - 0.02, tb['hi'][2] + 0.40), tgt=(c[0] + 0.02, c[1] + 0.005, tb['hi'][2]), fov=32, fill=2.0)
        ta = min(TAPS, key=lambda t_: t_['hi'][2])
        c = (ta['lo'] + ta['hi']) / 2
        SHOTS['tap_under'] = dict(exposure=-1.0, loc=(c[0] + 0.42, c[1] - 0.32, ta['lo'][2] - 0.50), tgt=(c[0], c[1] + 0.02, c[2]), fov=32, fill=4.0)
        SHOTS['tap_fixing'] = dict(exposure=-1.0, loc=(c[0] - 0.45, c[1] + 0.10, ta['hi'][2] + 0.45), tgt=(c[0], ta['hi'][1] + 0.04, c[2]), fov=26, fill=3.0)
    if len(COUPLERS) == 2:
        c0_ = min(COUPLERS, key=lambda c_: c_['x'])
        SHOTS['loop_rear'] = dict(exposure=-1.0, loc=(1.05, c0_['top'] + 0.55, c0_['z'] - 1.35), tgt=(0.0, c0_['top'] + 0.18, c0_['z']), fov=34)
        SHOTS['loop_wide'] = dict(exposure=-1.0, loc=(2.3, 3.0, -3.3), tgt=(-0.5, 2.4, -0.3), fov=30)
        SHOTS['coupler_close'] = dict(exposure=-1.0, loc=(c0_['x'] - 0.30, c0_['top'] + 0.13, c0_['z'] - 0.42), tgt=(c0_['x'], c0_['top'] + 0.035, c0_['z']), fov=30, fill=3.0)
        SHOTS['valve_close'] = dict(exposure=-1.0, loc=(c0_['x'] + 0.36, c0_['top'] + 0.20, c0_['z'] - 0.55), tgt=(c0_['x'], c0_['top'] + 0.30, c0_['z'] - 0.04), fov=30, fill=3.0)
        if 'manifold' in app:
            SHOTS['manifold_app'] = dict(loc=app['manifold'][0], tgt=app['manifold'][1], fov=35)
    if COVER:
        sg_ = COVER['sgn']
        SHOTS['side_cover'] = dict(loc=(sg_ * 2.7, 1.5, 1.2), tgt=(COVER['x_face'], 1.15, 0.0), fov=32)
        SHOTS['side_seam'] = dict(loc=(COVER['x_face'] + sg_ * 0.55, 1.32, 0.62), tgt=(COVER['x_face'], 1.14, 0.30), fov=30, fill=2.0)
        SHOTS['side_vent'] = dict(loc=(COVER['x_face'] + sg_ * 0.60, 0.62, 0.38), tgt=(COVER['x_face'], 0.42, 0.0), fov=30, fill=2.0)
    for spec in [OPTS['shot']] if 'shot' in OPTS else []:    # shot=name:x,y,z:x,y,z:fov[:apart]
        q = spec.split(':')
        SHOTS[q[0]] = dict(loc=[float(c) for c in q[1].split(',')], tgt=[float(c) for c in q[2].split(',')], fov=float(q[3]), apart='apart' in q[4:], pair='pair' in q[4:])
    views = [v for v in OPTS.get('views', ','.join(SHOTS)).split(',') if v]
    for v in views:
        if v not in SHOTS:
            print(f'{TAGP}_NOTE no view named {v}')
            continue
        sh = SHOTS[v]
        if sh.get('pair', True):
            pose(sh.get('apart', False), kit=False)
            take(sh, PREVIEW / f'{TAG}_{v}_before.jpg')
        pose(sh.get('apart', False), kit=True)
        take(sh, PREVIEW / f'{TAG}_{v}_after.jpg')
if FAIL:
    raise SystemExit(1)
