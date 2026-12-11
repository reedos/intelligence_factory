"""Real parts for the compute tray's stand-ins (level 4; project-wide audit of 12/06/2026, written 12/09/2026).

What: a kit of ADDED high-detail pieces for the compute tray of one chipset, in the tray's own coordinates, so Unreal
places every mesh at the tray's root with no offset (as the rack feed kit is placed, ue_if_rack_feed.py):
  SourceArt/hd/assets/tray-parts/tray-parts-<group>-<accel>.glb    one GLB per take-apart group the pieces ride with
  SourceArt/hd/assets/tray-parts/kit-<accel>.json                  every piece: what it stands over, group, looks, counts
<group> is the take-apart group of explode-tray-<accel>.json (front, cold, ...); the group that never moves (base) is
written as `static`. One mesh object per material in each GLB, named exactly as its material; +Y up; metres.

Why: the audit judged level 4 as 4K film frames and found named parts drawn as plain boxes ("box stand-ins for named
parts: OSFP modules and cages, the bus clip, the rear connectors; matte tan 'copper'"; "cube fittings, no joint from
manifold to branches"). The tray model is not rebuilt and nothing in it is changed. Its meshes are joined per material,
so a stand-in cannot be hidden on its own: every piece here is built to ENCLOSE the box it replaces (0.2 to 0.6 mm
outside it on every face a camera can see) or to sit over it. kit-<accel>.json still lists each stand-in's object,
material and bounds, should a later step cut them out of the tray model.

The pieces (each is built only where its stand-in is found in the chipset's model):
  osfp cage    stamped cage round each OSFP cage box (Vera Rubin: two ports stacked, four stacks; GB200/GB300: one port,
               four cages on their board): sheet top, sides and rear with punched vents (the rear left open where a
               coolant tube passes 0.2 mm behind it; no sheet underneath where the cage stands on a board), vented
               covers over the old side plates, a band of EMI spring fingers behind the bezel, a die-cast port bezel
               (Vera Rubin: a plate against the rear faces of the two front rails with four screws into them, which is
               what carries the cage when the front comes away, and a raised surround; GB200/GB300: a flange behind
               the face plate and a surround in front of it), light pipes between two stacked ports, and where there
               is room over the top a finned riding heat sink held by two spring clips.
  osfp module  the module nose in each cage: two-part die-cast shell, MPO receptacle with ferrule, guide pins and latch
               arms, air inlets, blank label plate (no text), a bail yoke on pivot pins and a pull tab with a finger
               window. DGX H100: its four rear cages stand side by side without a gap (a ganged cage, the website's
               fin blocks on top), so only the noses are built there, the pull tab on a lug under the receptacle
               (no room for a yoke); the ganged cage's own shell is not built.
  bus clip     the rack busbar connector at the rear: a moulded housing over the old block, two rows of silver-plated
               spring fingers (a contact bump and a flared tip each) either side of the busbar slot, guard cheeks,
               floor ears with screws. Vera Rubin (four bare copper plates): also two copper tails with washers and
               screws onto the power board, the tray's busbar landing, and a barrier between them. GB200/GB300 (a
               block with square copper fingers): the new fingers enclose the old ones; collars round the two cables.
  nv header    each rear blind-mate signal connector: die-cast shell, a shroud round a field of signal pin pairs with
               ground shields, two bullet-nosed guide posts, board ears with screws over the old screws, blank label.
  qd plug      the blind-mate liquid couplings: hex, grooved body, nose with O-ring, lead-in chamfer and a recessed
               poppet face (Vera Rubin: welded on each manifold's rear end; GB200/GB300: over the bare cylinder at
               each rear corner). Vera Rubin: also a domed cap with a hex bleed plug on each manifold's front end.
  port block, drop leg, tube joint   Vera Rubin's rigid loop, in place of its 7 mm cubes: a screwed port block where a
               branch enters a cold plate; from each manifold down to its row tube a drop pipe welded into the
               manifold, a union nut and an elbow block; a forged tee or elbow at every other joint; a compression
               nut and ferrule collar round every tube (a shorter nut where two bodies stand close). GB200/GB300 run
               hoses, whose ends were fitted on 11/19/2026 (tray_hose_fittings.py): nothing is added there.
Representative parts: OSFP proportions follow the public OSFP MSA (22.58 x 13.0 mm module), the bus clip follows the
Open Rack V3 pattern (two spring-finger rows gripping a vertical bar), the couplings a blind-mate quick disconnect, the
signal connector a shrouded backplane header; no vendor part is copied, nothing carries a name or a logo, and there is
no printed text. Coolant fittings are neutral steel (Reed, 11/14/2026). Copper is metallic copper; contacts are silver-
or gold-plated.
Not built (stand-ins that stay): the four small service sockets on Vera Rubin's front, the midplane connector
housings, the manifold brackets, the DGX H100's ganged cage shell, its power supplies and drive bays, and on
GB200/GB300 the RJ45 and drive-bay boxes of the front panel.

Where the numbers come from: nothing the pieces attach to is typed in. The script reads the grouped high-detail tray
(SourceArt/hd/explode-tray-<accel>.glb: the same triangles as compute-tray-<accel>-hd.glb, split by take-apart group;
the triangle totals of the two files are compared), splits it into connected pieces and finds each stand-in by its
surface colour, its group and its box (FIND below holds those signatures; they are the website's own drawing sizes,
src/scenes/tray-rubin.js and tray.js in the site's repository). Every position, size and group then comes from the
piece found. Typed in are the pieces' own design sizes (sheet thickness, finger pitch, nut sizes), marked "chosen" in
kit-<accel>.json beside what was "measured".

Checks (printed, and recorded in kit-<accel>.json). These end the run with exit code 1 unless check=0: a solid that is
not closed (every solid is tested when it is made, and wound outward by the sign of its volume); a piece that floats
(it must touch, within 0.35 mm, or cross existing geometry of its own take-apart group, or ride on a kit piece that
does); a written GLB whose meshes are not one a material, named as the material, or whose bounds differ from the built
numbers by more than 0.02 mm (the frame, proved on the file's own bytes); more than 600,000 triangles a chipset.
Recorded, not failed: clashes. For every piece, the existing triangles it crosses are counted by object, except where
the crossing lies inside the stand-in it encloses or inside a box it is built round by design (a tube in a fitting, the
rail a bezel is screwed to, the board edge a connector sits over). What is left is listed under the piece's "clashes",
with "old_part_crossed_it_too" where the website's own box already crossed the same thing (a fault of the old layout
the kit cannot move: Vera Rubin's lower module noses stand 2 mm inside the front rail, and the two inner ones meet the
handle legs). Round parts have 24 sides or more, 32 above 12 mm across, 48 above 30 mm (SEG; hexagons are hexagons by
intent); sheet under 0.4 mm thick keeps its sheared edges, every other edge is chamfered.

Frame and units: metres, the SITE frame the tray files hold (x right, y up, z toward the tray's front). The GLBs are
written +Y up and hold these numbers.

Usage:
blender -b --factory-startup --python-exit-code 1 -P Tools/blender_hd/tray_parts_kit_hd.py -- <rubin|gb200|gb300|h100>
        [out_dir] [preview_dir] [check=1] [views=<name,...>|none] [samples=64] [device=gpu|cpu] [before=1] [width=1920]
        [only=osfp,clip,nv,cooling]
out_dir defaults to SourceArt/hd/assets/tray-parts ("" also asks for the default); with preview_dir the script renders
Cycles stills of the kit with the tray (<accel>_<view>_after.png) and, with before=1, of the tray alone from the same
camera (..._before.png). Views: the app's own part views (app_<id>, read from Bundle/levels/4-tray-<accel>/
sidecar.json) and closer ones computed from the measured pieces (osfp_close, osfp_face, osfp_inside, osfp_apart: the
tray taken apart; clip_close, clip_rear, clip_inside, nv_close, nv_face, qd_close, cap_close, drop_close, port_close,
fittings_wide); `views=none` skips rendering. only= builds some kinds alone (for work on one part; not for delivery).
kit-<accel>.json: "files" (each GLB: group, the take-apart root it moves with, meshes and triangles), "looks" (material
-> linear base colour, metallic, roughness, finish word), "hide" (the stand-ins: mesh, material, box; none is a whole
mesh), "hide_instances" (the printed lid labels the level places over the old noses), "pieces" (each with what it
replaces, what carries it, clashes, measured and chosen numbers), "frame_proof", "notes".
Prints TRAY_PARTS_DONE, or TRAY_PARTS_FAIL lines and exit code 1."""
import os, sys, math, json, pathlib, struct, time
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils import geometry as mgeo
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
pos = [a for a in args if '=' not in a]
OPTS = dict(a.split('=', 1) for a in args if '=' in a)
ROOT = pathlib.Path(__file__).resolve().parents[2]


def refuse(why):
    print('TRAY_PARTS_FAIL ' + why)
    raise SystemExit(1)


ACCEL = pos[0] if pos else ''
if ACCEL not in ('rubin', 'gb200', 'gb300', 'h100'):
    refuse('first argument must be rubin, gb200, gb300 or h100')
for k in OPTS:
    if k not in ('check', 'views', 'samples', 'device', 'before', 'width', 'only'):
        refuse(f'unknown option {k}')
OUT = pathlib.Path(pos[1]).resolve() if len(pos) > 1 and pos[1] else (ROOT / 'SourceArt/hd/assets/tray-parts').resolve()      # '' asks for the default
PREVIEW = pathlib.Path(pos[2]).resolve() if len(pos) > 2 and pos[2] else None
CHECK = OPTS.get('check', '1') == '1'
SAMPLES = int(OPTS.get('samples', '64'))
DEVICE = OPTS.get('device', 'gpu')
BEFORE = OPTS.get('before', '1') == '1'
WIDTH = int(OPTS.get('width', '1920'))
ONLY = [s for s in OPTS.get('only', '').split(',') if s]          # build only these kinds (for work on one part)
EXPLODE_GLB = ROOT / f'SourceArt/hd/explode-tray-{ACCEL}.glb'
EXPLODE_JSON = EXPLODE_GLB.with_suffix('.json')
HD_GLB = ROOT / f'SourceArt/hd/compute-tray-{ACCEL}-hd.glb'
SIDECAR = ROOT / f'Bundle/levels/4-tray-{ACCEL}/sidecar.json'
BUDGET = 600000
mm = 0.001
TOUCH = 0.00035
pi, sin, cos, rad, sqrt = math.pi, math.sin, math.cos, math.radians, math.sqrt
FAIL, NOTES = [], []
T0 = time.time()


def say(*a):
    print('TRAY_PARTS', *a)
    sys.stdout.flush()


# ---------------------------------------------------------------------------------------------------------------------
# materials: name -> (base colour, linear RGB; metallic; roughness; finish word for M_IF_HDSurface; what it is)
# ---------------------------------------------------------------------------------------------------------------------
CAGE, SPRING, BEZEL, SINK, SHELL, LABEL, TAB, POLY, PIPE, FERR, GOLD, COPPER, SILVER, HOUS, FIT, SCREW, SEAL, BRKT, DIE, SHIELD = (
    'Tray cage steel', 'Tray cage spring', 'Tray bezel zinc', 'Tray heat sink aluminum', 'Tray module shell',
    'Tray module label', 'Tray pull tab', 'Tray connector polymer', 'Tray light pipe', 'Tray ferrule',
    'Tray contact gold', 'Tray busbar copper', 'Tray contact silver', 'Tray clip housing', 'Tray fitting steel',
    'Tray screw steel', 'Tray seal black', 'Tray bracket steel', 'Tray connector shell', 'Tray ground shield')
MATERIALS = {
    CAGE: ((0.60, 0.61, 0.60), 1.0, 0.36, 'Brushed', 'stamped cage sheet, tin-plated steel'),
    SPRING: ((0.72, 0.69, 0.62), 1.0, 0.28, 'none', 'EMI spring fingers and heat sink clips, plated spring alloy'),
    BEZEL: ((0.40, 0.41, 0.42), 1.0, 0.50, 'Blast', 'die-cast port bezel, bead-blasted nickel finish'),
    SINK: ((0.74, 0.75, 0.76), 1.0, 0.42, 'Blast', 'riding heat sink, clear-anodized aluminum'),
    SHELL: ((0.53, 0.53, 0.52), 1.0, 0.38, 'Blast', 'module and coupling die castings, nickel-plated zinc'),
    LABEL: ((0.78, 0.78, 0.75), 0.0, 0.62, 'none', 'blank module label plate'),
    TAB: ((0.045, 0.075, 0.115), 0.0, 0.66, 'Grain', 'pull tab and bail, moulded elastomer, slate blue'),
    POLY: ((0.012, 0.012, 0.014), 0.0, 0.55, 'Grain', 'black connector insulator (liquid-crystal polymer)'),
    PIPE: ((0.70, 0.80, 0.76), 0.0, 0.18, 'none', 'light pipe ends, clear polycarbonate'),
    FERR: ((0.50, 0.45, 0.34), 0.0, 0.50, 'none', 'MT ferrule, filled polymer'),
    GOLD: ((0.83, 0.61, 0.22), 1.0, 0.30, 'none', 'gold-plated signal contacts'),
    COPPER: ((0.90, 0.52, 0.36), 1.0, 0.30, 'Brushed', 'bare copper bar (the busbar landing)'),
    SILVER: ((0.93, 0.91, 0.86), 1.0, 0.24, 'none', 'silver-plated copper spring fingers'),
    HOUS: ((0.035, 0.037, 0.043), 0.0, 0.60, 'Grain', 'bus clip housing, glass-filled polymer'),
    FIT: ((0.60, 0.61, 0.62), 1.0, 0.32, 'Machined', 'coolant fittings, pipes and couplings: neutral stainless steel'),
    SCREW: ((0.62, 0.63, 0.64), 1.0, 0.34, 'Machined', 'zinc-plated screws'),
    SEAL: ((0.015, 0.015, 0.016), 0.0, 0.85, 'none', 'O-rings, EPDM'),
    BRKT: ((0.52, 0.54, 0.55), 1.0, 0.50, 'Blast', 'galvanized sheet brackets'),
    DIE: ((0.36, 0.37, 0.38), 1.0, 0.46, 'Blast', 'die-cast connector shell'),
    SHIELD: ((0.66, 0.66, 0.64), 1.0, 0.34, 'none', 'ground shield blades, tin-plated'),
}

# the website's surface colours (linear) that tell the stand-ins apart, whatever number the material was given
COL = {'galv': (0.423, 0.479, 0.546), 'nickel': (0.456, 0.515, 0.578), 'dark': (0.025, 0.030, 0.037),
       'copper': (0.479, 0.178, 0.056), 'black': (0.004, 0.004, 0.005), 'polymer': (0.205, 0.231, 0.262),
       'gold': (0.584, 0.356, 0.068), 'pcbblack': (0.007, 0.009, 0.010), 'clip': (0.023, 0.026, 0.033)}


# ---------------------------------------------------------------------------------------------------------------------
# reading the tray: every object of the grouped GLB as arrays in the site frame, its connected pieces, its BVH
# ---------------------------------------------------------------------------------------------------------------------
def glb_json(path):
    with open(path, 'rb') as f:
        head = f.read(20)
        return json.loads(f.read(struct.unpack_from('<I', head, 12)[0]))


def glb_triangles(path):
    js = glb_json(path)
    return sum(js['accessors'][p['indices']]['count'] // 3 for m in js['meshes'] for p in m['primitives'])


def read_glb(path):
    """[{name, group, mat, col, V, T}] read from the file's own bytes; no node of these files carries a transform."""
    data = pathlib.Path(path).read_bytes()
    jl = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + jl])
    bin0 = 20 + jl + 8
    kinds = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}

    def acc(i):
        a = js['accessors'][i]
        bv = js['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        dt = np.dtype(kinds[a['componentType']])
        off = bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', 0) or dt.itemsize * n
        return np.ndarray((a['count'], n), dtype=dt, buffer=data, offset=off, strides=(stride, dt.itemsize))
    out = []
    for nd in js['nodes']:
        if 'mesh' not in nd:
            if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix')):
                refuse(f'{path.name}: node {nd.get("name")} carries a transform; the kit expects the tray at its root')
            continue
        if any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix')):
            refuse(f'{path.name}: mesh node {nd.get("name")} carries a transform')
        for p in js['meshes'][nd['mesh']]['primitives']:
            m = js['materials'][p['material']]
            name = nd['name']
            grp = name.split('|')[0].replace('EXPLODE', '').strip() if name.startswith('EXPLODE') else ''
            out.append({'name': name, 'group': grp, 'mat': m['name'],
                        'col': tuple(m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])[:3]),
                        'V': acc(p['attributes']['POSITION']).astype(np.float64),
                        'T': acc(p['indices']).astype(np.int64).reshape(-1, 3)})
    return out


def components(V, T, tol=1e-5):
    """Connected pieces of a triangle soup (vertices welded by position): a label per triangle."""
    key = np.round(V / tol).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    tt = inv[T]
    lab = np.arange(inv.max() + 1)
    e = np.concatenate([tt[:, [0, 1]], tt[:, [1, 2]]])
    for _ in range(100000):
        m = np.minimum(lab[e[:, 0]], lab[e[:, 1]])
        new = lab.copy()
        np.minimum.at(new, e[:, 0], m)
        np.minimum.at(new, e[:, 1], m)
        while True:
            nn = new[new]
            if np.array_equal(nn, new):
                break
            new = nn
        if np.array_equal(new, lab):
            break
        lab = new
    return lab[tt[:, 0]]


class Tray:
    def __init__(self, path):
        self.objs = read_glb(path)
        for o in self.objs:
            o['lo'], o['hi'] = o['V'].min(0), o['V'].max(0)
        self.groups = sorted({o['group'] for o in self.objs})
        self.tris = sum(len(o['T']) for o in self.objs)
        self._bvh, self._isl = {}, {}

    def bvh(self, k):
        if k not in self._bvh:
            o = self.objs[k]
            self._bvh[k] = BVHTree.FromPolygons([tuple(v) for v in o['V']], [tuple(int(i) for i in t) for t in o['T']], epsilon=0.0)
        return self._bvh[k]

    def islands(self, k):
        """connected pieces of object k: [{lo, hi, n, obj, tris}]"""
        if k not in self._isl:
            o = self.objs[k]
            lab = components(o['V'], o['T'])
            ids, inv = np.unique(lab, return_inverse=True)
            P = o['V'][o['T']]                                   # (m, 3, 3)
            lo = np.full((len(ids), 3), np.inf)
            hi = np.full((len(ids), 3), -np.inf)
            np.minimum.at(lo, inv, P.min(1))
            np.maximum.at(hi, inv, P.max(1))
            n = np.bincount(inv)
            self._isl[k] = [{'lo': lo[i], 'hi': hi[i], 'n': int(n[i]), 'obj': k, 'id': i, 'inv': inv} for i in range(len(ids))]
        return self._isl[k]

    def find(self, col=None, group=None, mat=None, size=None, tol=0.0004, box=None, big=None):
        """Connected pieces by surface colour (a COL key), take-apart group, material name, box size (metres, None for
        any axis) and place (box = (lo, hi) the piece must lie in). big: lower bound on the size instead."""
        out = []
        for k, o in enumerate(self.objs):
            if group is not None and o['group'] != group:
                continue
            if mat is not None and o['mat'] != mat:
                continue
            if col is not None and max(abs(a - b) for a, b in zip(o['col'], COL[col])) > 0.006:
                continue
            if box is not None and (np.any(o['hi'] < np.array(box[0])) or np.any(o['lo'] > np.array(box[1]))):
                continue
            for it in self.islands(k):
                d = it['hi'] - it['lo']
                if size is not None and any(s is not None and abs(d[a] - s) > tol for a, s in enumerate(size)):
                    continue
                if big is not None and any(s is not None and d[a] < s for a, s in enumerate(big)):
                    continue
                if box is not None and (np.any(it['lo'] < np.array(box[0]) - 1e-6) or np.any(it['hi'] > np.array(box[1]) + 1e-6)):
                    continue
                out.append(it)
        return sorted(out, key=lambda it: (round(float(it['lo'][0]), 4), round(float(it['lo'][1]), 4), round(float(it['lo'][2]), 4)))

    def ray(self, origin, direction, dist=1.0, group=None, col=None, not_group=None):
        """nearest hit (point, distance, object index) over the objects asked for"""
        best = None
        a = np.array(origin, dtype=float)
        b = a + np.array(direction, dtype=float) * dist
        rlo, rhi = np.minimum(a, b) - 1e-4, np.maximum(a, b) + 1e-4
        for k, o in enumerate(self.objs):
            if np.any(o['hi'] < rlo) or np.any(o['lo'] > rhi):
                continue
            if (group is not None and o['group'] != group) or (not_group is not None and o['group'] == not_group):
                continue
            if col is not None and max(abs(a - b) for a, b in zip(o['col'], COL[col])) > 0.006:
                continue
            hit = self.bvh(k).ray_cast(Vector(origin), Vector(direction), dist)
            if hit[0] is not None and (best is None or hit[3] < best[1]):
                best = (np.array(hit[0]), hit[3], k)
        return best

    def ref(self, it):
        """how kit.json names a stand-in: the object of the grouped file, the mesh of the tray model, its box"""
        o = self.objs[it['obj']]
        return {'explode_object': o['name'], 'tray_mesh': 'Blender hardware ' + o['mat'], 'material': o['mat'], 'group': o['group'],
                'lo': [round(float(v), 5) for v in it['lo']], 'hi': [round(float(v), 5) for v in it['hi']], 'triangles': it['n']}


# ---------------------------------------------------------------------------------------------------------------------
# solids: every helper returns (vertices, triangles) of ONE closed solid in local coordinates (u, v, w)
# ---------------------------------------------------------------------------------------------------------------------
def SEG(d):
    """sides to the turn for a round part d across"""
    return 24 if d < 0.012 else 32 if d < 0.03 else 48


def _tri(F):
    out = []
    for f in F:
        for i in range(1, len(f) - 1):
            out.append((f[0], f[i], f[i + 1]))
    return np.array(out, dtype=np.int64)


def _closed(V, T, what=''):
    """outward winding (by the sign of the volume) and, when checking, every edge shared by exactly two triangles"""
    V = np.asarray(V, dtype=np.float64)
    c = V - V.mean(0)
    vol = np.einsum('ij,ij->i', c[T[:, 0]], np.cross(c[T[:, 1]], c[T[:, 2]])).sum()
    if vol < 0:
        T = T[:, ::-1].copy()
    if CHECK:
        n = len(V)
        e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
        fw = np.sort(e[:, 0] * n + e[:, 1])
        bw = np.sort(e[:, 1] * n + e[:, 0])
        if len(np.unique(fw)) != len(fw) or not np.array_equal(fw, bw):
            FAIL.append(f'a solid is not closed ({what or "unnamed"}, {len(T)} triangles)')
    return V, T


def cbox(lo, hi, c=0.0002):
    """a box with every edge chamfered by c"""
    lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float)
    c = min(c, 0.45 * float((hi - lo).min()))
    V, idx = [], {}
    for s in np.ndindex(2, 2, 2):
        corner = np.where(np.array(s) == 1, hi, lo)
        inward = np.where(np.array(s) == 1, -c, c)
        for ax in range(3):
            p = corner + inward
            p[ax] = corner[ax]
            idx[(*s, ax)] = len(V)
            V.append(p)
    F = []
    for ax in range(3):
        o = [k for k in range(3) if k != ax]
        for s in (0, 1):
            q = []
            for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                key = [0, 0, 0]
                key[ax], key[o[0]], key[o[1]] = s, a, b
                q.append(idx[(*key, ax)])
            F.append(q)
        for a in (0, 1):
            for b in (0, 1):
                k0 = [0, 0, 0]
                k0[o[0]], k0[o[1]] = a, b
                k1 = list(k0)
                k1[ax] = 1
                F.append([idx[(*k0, o[0])], idx[(*k1, o[0])], idx[(*k1, o[1])], idx[(*k0, o[1])]])
    for s in np.ndindex(2, 2, 2):
        F.append([idx[(*s, 0)], idx[(*s, 1)], idx[(*s, 2)]])
    V = np.array(V)
    ctr = V.mean(0)
    T = []
    for f in F:
        nrm = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
        if nrm @ (V[f].mean(0) - ctr) < 0:
            f = f[::-1]
        T += [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]
    return _closed(V, np.array(T, dtype=np.int64), 'cbox')


def lathe(prof, seg=32, phase=0.0):
    """A turned solid about the local w axis. prof: [(w, r) or (w, r, f)] along the outside, f(theta) an optional
    factor on r (lobes, flutes, hexagons); r = 0 is a pole. Open ends are capped flat."""
    pts = [(p[0], p[1], p[2] if len(p) > 2 else None) for p in prof]
    if pts[0][1] > 1e-9:
        pts.insert(0, (pts[0][0], 0.0, None))
    if pts[-1][1] > 1e-9:
        pts.append((pts[-1][0], 0.0, None))
    th = phase + np.arange(seg) * 2 * pi / seg
    V, rings = [], []
    for a, r, f in pts:
        if r <= 1e-9:
            rings.append((len(V), 1))
            V.append((0.0, 0.0, a))
        else:
            rr = r * (np.array([f(t) for t in th]) if f else np.ones(seg))
            rings.append((len(V), seg))
            V.extend(zip(rr * np.cos(th), rr * np.sin(th), np.full(seg, a)))
    T = []
    for (i0, n0), (i1, n1) in zip(rings, rings[1:]):
        if n0 == 1 and n1 == 1:
            continue
        for k in range(seg):
            k2 = (k + 1) % seg
            if n0 == 1:
                T.append((i0, i1 + k, i1 + k2))
            elif n1 == 1:
                T.append((i0 + k, i1, i0 + k2))
            else:
                T += [(i0 + k, i1 + k, i1 + k2), (i0 + k, i1 + k2, i0 + k2)]
    return _closed(np.array(V), np.array(T, dtype=np.int64), 'lathe')


def hexf(th):
    """radius factor that turns a circle through the corners into a hexagon (flats at 30 degrees + k 60)"""
    a = (th % (pi / 3)) - pi / 6
    return cos(pi / 6) / cos(a)


def lobes(n, depth):
    return lambda th: 1.0 - depth * (0.5 - 0.5 * cos(n * th))


def area2(P):
    P = np.asarray(P)
    x, y = P[:, 0], P[:, 1]
    return float((x * np.roll(y, -1) - np.roll(x, -1) * y).sum())


def offset_loop(P, d):
    """a closed outline moved to its left by d (inward for a counter-clockwise one), mitred"""
    P = np.asarray(P, dtype=float)
    E = np.roll(P, -1, 0) - P
    L = E / np.maximum(np.linalg.norm(E, axis=1), 1e-12)[:, None]
    N = np.stack([-L[:, 1], L[:, 0]], 1)
    Np = np.roll(N, 1, 0)
    s = 1.0 + (N * Np).sum(1)
    return P + d * (N + Np) / np.maximum(s, 0.35)[:, None]


def prism(outer, w0, w1, holes=(), c=0.0):
    """An outline in (u, v), with holes, from w0 to w1; c chamfers the top and bottom edges (holes included)."""
    loops = [np.asarray(outer, dtype=float)] + [np.asarray(h, dtype=float) for h in holes]
    loops = [lp if (area2(lp) > 0) == (i == 0) else lp[::-1] for i, lp in enumerate(loops)]
    c = min(c, 0.45 * abs(w1 - w0))
    layers = [(w0, c), (w0 + c, 0.0), (w1 - c, 0.0), (w1, c)] if c > 0 else [(w0, 0.0), (w1, 0.0)]
    n = sum(len(lp) for lp in loops)
    V = []
    for w, inset in layers:
        for lp in loops:
            q = offset_loop(lp, inset) if inset else lp
            V.extend((p[0], p[1], w) for p in q)
    V = np.array(V)
    T = []
    cap0 = [[Vector((p[0], p[1], 0.0)) for p in (offset_loop(lp, c) if c else lp)] for lp in loops]
    tris = [t for t in mgeo.tessellate_polygon(cap0)]
    flat = np.array([(p.x, p.y) for lp in cap0 for p in lp])
    sign = sum(area2(flat[list(t)]) for t in tris)
    for t in tris:
        t = t if sign > 0 else t[::-1]
        T.append((t[2], t[1], t[0]))                                           # bottom, facing -w
        T.append(tuple(i + n * (len(layers) - 1) for i in t))                  # top, facing +w
    for li in range(len(layers) - 1):
        base = 0
        for lp in loops:
            m = len(lp)
            for i in range(m):
                j = (i + 1) % m
                a, b = li * n + base + i, li * n + base + j
                T += [(a, b, b + n), (a, b + n, a + n)]
            base += m
    return _closed(V, np.array(T, dtype=np.int64), 'prism')


def offset_path(P, d):
    """an open polyline moved to its left by d"""
    P = np.asarray(P, dtype=float)
    E = P[1:] - P[:-1]
    L = E / np.maximum(np.linalg.norm(E, axis=1), 1e-12)[:, None]
    N = np.stack([-L[:, 1], L[:, 0]], 1)
    out = [P[0] + d * N[0]]
    for i in range(1, len(P) - 1):
        s = 1.0 + N[i - 1] @ N[i]
        out.append(P[i] + d * (N[i - 1] + N[i]) / max(s, 0.35))
    out.append(P[-1] + d * N[-1])
    return np.array(out)


def sheet(path, t, w0, w1, c=0.0):
    """bent sheet: a polyline in (u, v) thickened by t to its left, from w0 to w1"""
    P = np.asarray(path, dtype=float)
    return prism(np.concatenate([P, offset_path(P, t)[::-1]]), w0, w1, c=c)


def bend(P, r, n=5):
    """a polyline (2D or 3D) with its inner corners rounded over a tangent length r"""
    P = [np.asarray(p, dtype=float) for p in P]
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c_ = P[i - 1], P[i], P[i + 1]
        d1, d2 = b - a, c_ - b
        l1, l2 = np.linalg.norm(d1), np.linalg.norm(d2)
        rr = min(r, l1 / 2, l2 / 2)
        p0, p1 = b - d1 / l1 * rr, b + d2 / l2 * rr
        for k in range(n + 1):
            t = k / n
            out.append(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t)
    out.append(P[-1])
    return np.array(out)


def tube(P, r, seg=24):
    """a round bar along a polyline (3D), capped flat at both ends; r a number or one per point"""
    P = np.asarray(P, dtype=float)
    n = len(P)
    R = np.full(n, r) if np.isscalar(r) else np.asarray(r, dtype=float)
    tg = np.empty_like(P)
    tg[0], tg[-1] = P[1] - P[0], P[-1] - P[-2]
    tg[1:-1] = P[2:] - P[:-2]
    tg /= np.linalg.norm(tg, axis=1)[:, None]
    ref = np.array([0.0, 1.0, 0.0]) if abs(tg[0][1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    nx = np.cross(tg[0], ref)
    nx /= np.linalg.norm(nx)
    th = np.arange(seg) * 2 * pi / seg
    V, T = [P[0]], []
    for i in range(n):
        if i:
            nx = nx - tg[i] * (nx @ tg[i])
            nx /= np.linalg.norm(nx)
        ny = np.cross(tg[i], nx)
        V.extend(P[i] + R[i] * (np.outer(np.cos(th), nx) + np.outer(np.sin(th), ny)))
    V.append(P[-1])
    last = len(V) - 1
    for k in range(seg):
        k2 = (k + 1) % seg
        T.append((0, 1 + k, 1 + k2))
        T.append((1 + (n - 1) * seg + k, last, 1 + (n - 1) * seg + k2))
        for i in range(n - 1):
            a, b = 1 + i * seg, 1 + (i + 1) * seg
            T += [(a + k, b + k, b + k2), (a + k, b + k2, a + k2)]
    return _closed(np.array(V), np.array(T, dtype=np.int64), 'tube')


def rrect(u0, v0, u1, v1, r, n=6):
    """a rectangle with rounded corners, counter-clockwise"""
    r = min(r, 0.499 * (u1 - u0), 0.499 * (v1 - v0))
    out = []
    for cu, cv, a0 in ((u1 - r, v0 + r, -pi / 2), (u1 - r, v1 - r, 0.0), (u0 + r, v1 - r, pi / 2), (u0 + r, v0 + r, pi)):
        for k in range(n + 1):
            a = a0 + (pi / 2) * k / n
            out.append((cu + r * cos(a), cv + r * sin(a)))
    return np.array(out)


def circ(cu, cv, r, n=24):
    return np.array([(cu + r * cos(2 * pi * k / n), cv + r * sin(2 * pi * k / n)) for k in range(n)])


def frame(origin, U=(1, 0, 0), V=(0, 1, 0)):
    """local (u, v, w) -> site: a 4x4 matrix; w = u x v"""
    U, V = np.asarray(U, dtype=float), np.asarray(V, dtype=float)
    M = np.eye(4)
    M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = U, V, np.cross(U, V), origin
    return M


def facing(origin, front=True):
    """a frame whose w looks out of the tray's front (+z) or rear (-z), v up"""
    return frame(origin, (1, 0, 0) if front else (-1, 0, 0), (0, 1, 0))


def along(origin, w):
    """a frame whose w axis is the given direction (for turned parts)"""
    w = np.asarray(w, dtype=float)
    w = w / np.linalg.norm(w)
    ref = np.array([0.0, 1.0, 0.0]) if abs(w[1]) < 0.9 else np.array([0.0, 0.0, 1.0])
    u = np.cross(ref, w)
    u /= np.linalg.norm(u)
    return frame(origin, u, np.cross(w, u))


# ---------------------------------------------------------------------------------------------------------------------
# the kit: pieces, each a set of solids by material, in the site frame
# ---------------------------------------------------------------------------------------------------------------------
class Kit:
    def __init__(self):
        self.pieces = []
        self.stack = [np.eye(4)]
        self.cur = None

    def piece(self, kind, name, group, what, replaces=(), encloses=(), may_enter=(), rides=None, measured=None, chosen=None, inherited=None):
        """Start a piece. replaces: stand-ins (Tray.ref); encloses / may_enter: boxes (lo, hi) of existing geometry the
        piece is built round (the stand-in itself; a tube, board or rail it seats on by design)."""
        self.cur = {'kind': kind, 'name': name, 'group': group, 'what': what, 'replaces': list(replaces),
                    'encloses': [(np.array(a, dtype=float), np.array(b, dtype=float)) for a, b in encloses],
                    'may_enter': [(np.array(a, dtype=float), np.array(b, dtype=float)) for a, b in may_enter],
                    'rides': rides, 'measured': measured or {}, 'chosen': chosen or {}, 'inherited': inherited or [], 'solids': []}
        self.pieces.append(self.cur)
        return self.cur

    def push(self, M):
        self.stack.append(self.stack[-1] @ M)

    def pop(self):
        self.stack.pop()

    def add(self, mat, solid, M=None):
        V, T = solid
        A = self.stack[-1] if M is None else self.stack[-1] @ M
        V = V @ A[:3, :3].T + A[:3, 3]
        if np.linalg.det(A[:3, :3]) < 0:
            T = T[:, ::-1]
        self.cur['solids'].append((mat, V, T))

    def box(self, mat, lo, hi, c=0.0002):
        self.add(mat, cbox(np.array(lo, dtype=float), np.array(hi, dtype=float), c))


K = Kit()
want = lambda kind: not ONLY or kind in ONLY
grow = lambda lo, hi, d: (np.asarray(lo) - d, np.asarray(hi) + d)
r5 = lambda v: round(float(v), 5)
r5l = lambda a: [r5(v) for v in a]


def screw(mat, d=0.003, h=0.0012, drive='lobe'):
    """a pan-head screw head standing on local w = 0, with a six-lobe or hex recess"""
    r = d / 2
    rd = r * 0.52
    f = lobes(6, 0.22) if drive == 'lobe' else hexf
    seg = 36
    return lathe([(0.0, r), (h * 0.55, r), (h * 0.85, r * 0.9), (h, r * 0.72), (h, rd * 1.12, f), (h - min(h * 0.6, rd), rd, f)], seg)


def hexnut(af, w0, w1, c=None):
    """a hexagon prism across the flats af, corners chamfered (flats above and below in u, v: a corner points to +u)"""
    rc = af / 2 / cos(pi / 6)
    c = af * 0.06 if c is None else c
    return lathe([(w0, rc - c * 1.6, hexf), (w0 + c, rc, hexf), (w1 - c, rc, hexf), (w1, rc - c * 1.6, hexf)], 6, phase=0.0)


def to_local(M, lo, hi):
    """a site box in a frame's own coordinates"""
    R, o = M[:3, :3], M[:3, 3]
    c = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
    q = (c - o) @ R
    return q.min(0), q.max(0)


def to_site(M, lo, hi):
    c = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
    q = c @ M[:3, :3].T + M[:3, 3]
    return q.min(0), q.max(0)


PL_UW = frame((0, 0, 0), (1, 0, 0), (0, 0, -1))      # outlines in (u, -w), extruded along +v
PL_WV = frame((0, 0, 0), (0, 0, -1), (0, 1, 0))      # outlines in (-w, v), extruded along +u


def hole_grid(a0, a1, b0, b1, pitch, r, n=24):
    """round holes on a staggered grid inside a rectangle"""
    out = []
    rows = max(1, int((b1 - b0 - 2 * r) / (pitch * 0.866)) + 1)
    for j in range(rows):
        b = (b0 + b1) / 2 + (j - (rows - 1) / 2) * pitch * 0.866
        cols = max(1, int((a1 - a0 - 2 * r - (pitch / 2 if j % 2 else 0)) / pitch) + 1)
        for i in range(cols):
            a = (a0 + a1) / 2 + (i - (cols - 1) / 2) * pitch
            out.append(circ(a, b, r, n))
    return out


def slot_row(a0, a1, b, length, width, count):
    """obround slots, long side along a, spread between a0 and a1 at height b"""
    out = []
    for i in range(count):
        a = a0 + (a1 - a0) * (i + 0.5) / count
        out.append(rrect(a - length / 2, b - width / 2, a + length / 2, b + width / 2, width / 2, 12))
    return out


# ---------------------------------------------------------------------------------------------------------------------
# OSFP cages and modules
# ---------------------------------------------------------------------------------------------------------------------
SHEET, GAP = 0.35 * mm, 0.12 * mm                    # cage sheet; air between the old box and the new sheet (chosen)


def find_osfp(T):
    """The cage boxes (the website's galvanized 24.6 x 14.8 mm boxes), stacked where they stand over each other, each
    with its module nose (22.6 x 13.0 mm), everything else drawn round them, and the rails that carry the front."""
    cages = [c for c in T.find(col='galv', size=(24.6 * mm, 14.8 * mm, None)) if 0.035 < c['hi'][2] - c['lo'][2] < 0.060]
    noses = T.find(col='nickel', size=(22.6 * mm, 13.0 * mm, None))
    stacks = []
    for c in cages:
        ctr = (c['lo'] + c['hi']) / 2
        nose = next((n for n in noses if abs((n['lo'][0] + n['hi'][0]) / 2 - ctr[0]) < 1 * mm and abs((n['lo'][1] + n['hi'][1]) / 2 - ctr[1]) < 1.5 * mm
                     and n['lo'][2] < c['hi'][2] + 1 * mm and n['hi'][2] > c['lo'][2] - 1 * mm), None)
        if nose is None:
            NOTES.append(f'cage box at {r5l(ctr)} has no module nose: left alone')
            continue
        c['nose'] = nose
        c['front'] = (nose['lo'][2] + nose['hi'][2]) / 2 > ctr[2]
        st = next((s for s in stacks if abs(s['x'] - ctr[0]) < 1 * mm and s['front'] == c['front'] and c['lo'][1] - s['cages'][-1]['hi'][1] < 6 * mm), None)
        if st:
            st['cages'].append(c)
        else:
            stacks.append({'x': float(ctr[0]), 'front': c['front'], 'cages': [c], 'group': T.objs[c['obj']]['group']})
    for s in stacks:
        c0 = s['cages'][0]
        # cages standing side by side without a gap (a ganged cage): no room for a shell or a bail round each
        s['gang'] = any(o is not s and o['front'] == s['front'] and abs(o['x'] - s['x']) < 1.1 * float(c0['hi'][0] - c0['lo'][0]) and abs(o['cages'][0]['lo'][1] - c0['lo'][1]) < 0.02 for o in stacks)
        zm = float(c0['hi'][2] if s['front'] else c0['lo'][2])                    # the mouth plane
        s['M'] = facing((s['x'], float(c0['lo'][1]), zm), s['front'])
        s['W2'] = float(c0['hi'][0] - c0['lo'][0]) / 2
        s['D'] = float(c0['hi'][2] - c0['lo'][2])
        s['ports'] = [(float(c['lo'][1] - c0['lo'][1]), float(c['hi'][1] - c0['lo'][1])) for c in s['cages']]
        H = s['ports'][-1][1]
        # everything else the website drew round the stack: inside a zone round the boxes and their noses
        zlo, zhi = to_site(s['M'], (-s['W2'] - 2.6 * mm, -2.2 * mm, -s['D'] - 0.2 * mm), (s['W2'] + 2.6 * mm, H + 2.2 * mm, 16 * mm))
        s['extras'], s['mod_extras'] = [], [[] for _ in s['cages']]
        for k, o in enumerate(T.objs):
            if np.any(o['hi'] < zlo) or np.any(o['lo'] > zhi):
                continue
            for it in T.islands(k):
                if np.any(it['lo'] < zlo - 1e-6) or np.any(it['hi'] > zhi + 1e-6) or any(it is c or it is c['nose'] for c in s['cages']):
                    continue
                llo, lhi = to_local(s['M'], it['lo'], it['hi'])
                it = dict(it, llo=llo, lhi=lhi)
                if llo[2] > 3 * mm or lhi[2] > 8 * mm:               # stands out of the mouth: part of a module
                    pk = min(range(len(s['ports'])), key=lambda j: abs((llo[1] + lhi[1]) / 2 - sum(s['ports'][j]) / 2))
                    s['mod_extras'][pk].append(it)
                else:
                    s['extras'].append(it)
        ex = s['extras']
        s['fin_u'] = max([s['W2']] + [float(max(-e['llo'][0], e['lhi'][0])) for e in ex])
        s['frame_w'] = max([0.0] + [float(e['lhi'][2]) for e in ex])
        s['frame_v0'] = min([0.0] + [float(e['llo'][1]) for e in ex])
        s['frame_v1'] = max([H] + [float(e['lhi'][1]) for e in ex])
        s['fins'] = [(e['llo'], e['lhi']) for e in ex if max(-e['llo'][0], e['lhi'][0]) > s['W2'] + 0.5 * mm and e['llo'][2] < -10 * mm]
        # the rails across the front that the bezel is screwed to: long bars of the cage's own group in front of the mouth
        s['rails'] = []
        for r in T.find(group=s['group'], big=(0.25, None, None)):
            llo, lhi = to_local(s['M'], r['lo'], r['hi'])
            if -1.5 * mm < llo[2] < 8 * mm and lhi[1] - llo[1] < 15 * mm and lhi[2] - llo[2] > 2 * mm and lhi[1] > -8 * mm and llo[1] < H + 8 * mm:
                s['rails'].append({'v0': float(llo[1]), 'v1': float(lhi[1]), 'w': float(llo[2]), 'it': r})
        # a face plate the mouths look through: a thin sheet of the cage's group across the mouth
        s['plate'] = None
        for k, o in enumerate(T.objs):
            if o['group'] != s['group']:
                continue
            for it in T.islands(k):
                llo, lhi = to_local(s['M'], it['lo'], it['hi'])
                if lhi[2] - llo[2] < 1.6 * mm and -0.5 * mm < llo[2] < 5 * mm and lhi[0] - llo[0] > 0.03 and lhi[1] - llo[1] > 0.02 and llo[0] < s['W2'] and lhi[0] > -s['W2'] and llo[1] < H / 2 < lhi[1]:
                    s['plate'] = (min(float(llo[2]), s['plate'][0]), max(float(lhi[2]), s['plate'][1]), s['plate'][2] + [it]) if s['plate'] else (float(llo[2]), float(lhi[2]), [it])
        # what of another group stands right behind the cage (a coolant tube): the rear sheet leaves that band open
        s['blocked'] = None
        hits = []
        for vv in np.arange(-1 * mm, H + 1 * mm, 0.25 * mm):
            for uu in (-0.8 * s['W2'], 0.0, 0.8 * s['W2']):
                p0 = (s['M'] @ np.array([uu, vv, -s['D'] - 0.01 * mm, 1.0]))[:3]
                if T.ray(p0, -s['M'][:3, 2], 0.8 * mm, not_group=s['group']) is not None:
                    hits.append(float(vv))
        if hits:
            s['blocked'] = (min(hits) - 0.25 * mm, max(hits) + 0.25 * mm)
        # a board right under the cage (it stands on it): then the cage has no sheet underneath
        side = T.ray((s['M'] @ np.array([s['W2'] + 1.5 * mm, 2 * mm, -s['D'] * 0.5, 1.0]))[:3], (0, -1, 0), 3.5 * mm)
        s['board_v'] = float(side[0][1] - s['M'][1, 3]) if side is not None else None
        s['on_board'] = any(T.ray((s['M'] @ np.array([uu, -1.5 * mm, -s['D'] * q, 1.0]))[:3], (0, 1, 0), 1.45 * mm) is not None for uu in (-0.5 * s['W2'], 0.5 * s['W2']) for q in (0.3, 0.7))
        # the modules
        s['mods'] = []
        for j, c in enumerate(s['cages']):
            nlo, nhi = to_local(s['M'], c['nose']['lo'], c['nose']['hi'])
            me = s['mod_extras'][j]
            pv = s['ports'][j][0]
            m = {'u': float(nhi[0]), 'v0': float(nlo[1] - pv), 'v1': float(nhi[1] - pv), 'w1': float(nhi[2]), 'extras': me, 'nose': c['nose']}
            face = [e for e in me if e['lhi'][2] - e['llo'][2] < 1.2 * mm and e['llo'][2] > nhi[2] - 0.3 * mm]       # the port face plate
            m['face_w'] = max([m['w1']] + [float(e['lhi'][2]) for e in face])
            m['port_v'] = float(np.mean([(e['llo'][1] + e['lhi'][1]) / 2 for e in face]) - pv) if face else (m['v0'] + m['v1']) / 2
            fid = {id(e) for e in face}
            bail = [e for e in me if id(e) not in fid and max(-e['llo'][0], e['lhi'][0]) > m['u'] + 0.2 * mm]
            fid |= {id(e) for e in bail}
            m['bail'] = None
            if bail:
                m['bail'] = {'u': float(max(max(-e['llo'][0], e['lhi'][0]) for e in bail)), 'v0': float(min(e['llo'][1] for e in bail) - pv),
                             'v1': float(max(e['lhi'][1] for e in bail) - pv), 'w1': float(max(e['lhi'][2] for e in bail))}
            m['top'] = max([m['v1']] + [float(e['lhi'][1] - pv) for e in me if id(e) not in fid])
            m['bot'] = min([m['v0']] + [float(e['llo'][1] - pv) for e in me if id(e) not in fid])
            s['mods'].append(m)
    return stacks


def build_cage(s, name):
    """One cage stack round its boxes, in the stack's frame: u across, v up from the lowest box's underside, w out of the
    mouth (0 at the old box's mouth)."""
    W2, D, H, ports = s['W2'], s['D'], s['ports'][-1][1], s['ports']
    t, g = SHEET, GAP
    uo = W2 + g + t                                          # outer face of the side sheet
    rear = -D - g
    wf = -0.5 * mm                                           # the sheets end here, behind the bezel plate
    vb = max(-g, s['board_v'] + 0.03 * mm) if s['on_board'] and s['board_v'] is not None else -g       # the sheets' lower edge: on the board, where there is one
    K.push(s['M'])
    # --- stamped shell: top (vents behind the heat sink), underside, sides, rear (vents; open where a tube passes)
    K.push(frame((0, H + g, 0), (1, 0, 0), (0, 0, -1)))      # (u, -w) outlines, +v up
    top_holes = hole_grid(-W2 + 1.6 * mm, W2 - 1.6 * mm, D - 6.4 * mm, D - 0.9 * mm, 2.5 * mm, 0.75 * mm)
    K.add(CAGE, prism(rrect(-uo, -wf, uo, -rear + t, 0.3 * mm, 2), 0.0, t, holes=top_holes))
    K.pop()
    if not s['on_board']:
        K.box(CAGE, (-uo, -g - t, rear - t), (uo, -g, wf), 0.08 * mm)
    for sd in (-1, 1):
        K.box(CAGE, (sd * (W2 + g), vb, rear), (sd * uo, H + g, wf), 0.08 * mm)
    bands = [(vb, H + g)] if not s['blocked'] else [(vb, s['blocked'][0] - 0.5 * mm), (s['blocked'][1] + 0.5 * mm, H + g)]
    for b0, b1 in bands:
        if b1 - b0 < 3 * mm:
            continue
        holes = hole_grid(-W2 + 1.8 * mm, W2 - 1.8 * mm, b0 + 1.5 * mm, b1 - 1.5 * mm, 3.1 * mm, 0.95 * mm)
        K.add(CAGE, prism(rrect(-W2 - g, b0, W2 + g, b1, 0.2 * mm, 2), rear - t, rear, holes=holes))
    # --- vented covers over the old side plates (a hat section on each side of each port)
    cu = s['fin_u'] + g + t                                  # outer face of the covers
    covers = []
    for (f_lo, f_hi) in s['fins']:
        sd = 1 if f_hi[0] > 0 else -1
        v0, v1, w0 = max(vb, float(f_lo[1]) - 0.5 * mm), float(f_hi[1]) + 0.5 * mm, float(f_lo[2]) - 0.8 * mm
        covers.append((sd, v0, v1))
        K.push(frame((sd * (cu - t), 0, 0), (0, 0, -1), (0, 1, 0)) if sd > 0 else frame((sd * cu, 0, 0), (0, 0, -1), (0, 1, 0)))
        rows = [v0 + (v1 - v0) * q for q in (0.3, 0.7)]
        holes = [h for b in rows for h in slot_row(-wf + 11 * mm, -w0 - 2 * mm, b, 2.8 * mm, 1.0 * mm, 7)]
        K.add(CAGE, prism(rrect(-wf, v0, -w0, v1, 0.25 * mm, 2), 0.0, t, holes=holes))
        K.pop()
        for vv in (v0, v1 - t):                              # the hat's flanges back to the cage side
            K.box(CAGE, (sd * uo, vv, w0), (sd * (cu - t), vv + t, wf), 0.06 * mm)
        K.box(CAGE, (sd * uo, v0 + t, w0), (sd * (cu - t), v1 - t, w0 + t), 0.06 * mm)
    # --- EMI spring fingers: a band on the top and on the covers, just behind the bezel
    fl, fh, fw, fp, ft = 7.2 * mm, 0.85 * mm, 1.05 * mm, 1.6 * mm, 0.12 * mm
    prof = [(1.3 * mm + fl * q, fh * sin(pi * q) ** 0.8 + 0.02 * mm) for q in np.linspace(0, 1, 9)]
    finger = sheet(prof, ft, -fw / 2, fw / 2)
    if s.get('sink_room', 1.0) > fh + ft + 0.3 * mm:         # room for them over the top
        K.box(SPRING, (-uo, H + g + t, wf - 8.8 * mm), (uo, H + g + t + ft, wf - 0.2 * mm), 0.03 * mm)
        n = int((2 * uo - 1.0 * mm) / fp)
        for i in range(n):
            K.add(SPRING, finger, frame(((i - (n - 1) / 2) * fp, H + g + t + ft, wf + 0.5 * mm), (0, 0, -1), (0, 1, 0)))
    for sd, v0, v1 in covers:
        K.box(SPRING, (sd * cu, v0 + 0.3 * mm, wf - 8.8 * mm), (sd * (cu + ft), v1 - 0.3 * mm, wf - 0.2 * mm), 0.03 * mm)
        n = int((v1 - v0 - 1.4 * mm) / fp)
        for i in range(n):
            vc = (v0 + v1) / 2 + (i - (n - 1) / 2) * fp
            K.add(SPRING, finger, frame((sd * (cu + ft), vc, wf + 0.5 * mm), (0, 0, -1), (sd, 0, 0)))
    # --- the port bezel: a plate against the rails' rear faces (or behind a face plate), a raised surround, screws
    rails = sorted(s['rails'], key=lambda r: r['v0'])
    behind = [r for r in rails if r['w'] > wf + 0.3 * mm]                # rails the plate can stand behind
    wr = min([r['w'] for r in behind] + [s['frame_w'] + 0.3 * mm])      # the plate's front face: those rails' rear plane
    lip = s['frame_w'] + 0.35 * mm                                       # the surround stands over the old frames
    bu = cu + 0.65 * mm
    below = [r for r in rails if r['v1'] < H / 2]
    above = [r for r in rails if r['v0'] > H / 2]
    bv0 = ((below[-1]['v0'] + 1.5 * mm) if any(below[-1] is q for q in behind) else below[-1]['v1'] + 0.06 * mm) if below else s['frame_v0'] - 0.6 * mm
    bv1 = ((above[0]['v0'] + 3.8 * mm) if any(above[0] is q for q in behind) else above[0]['v0'] - 0.06 * mm) if above else s['frame_v1'] + 0.6 * mm
    bv1 = min(bv1, H + g + t + max(s.get('sink_room', 1.0), 0.0) - 0.1 * mm) if not above else bv1          # under whatever stands over the cage
    opens = []
    for j, m in enumerate(s['mods']):
        pv = ports[j][0]
        opens.append((-(m['u'] + 0.4 * mm), pv + m['bot'] - 0.4 * mm, m['u'] + 0.4 * mm, pv + m['top'] + 0.6 * mm))

    def plate(uh, v0, v1, w0, w1, c):
        """a plate with the port openings; an opening that runs out of the plate's lower edge leaves it open there"""
        outer, holes = [(uh, v0), (uh, v1 - 0.6 * mm), (uh - 0.6 * mm, v1), (-uh + 0.6 * mm, v1), (-uh, v1 - 0.6 * mm), (-uh, v0)], []
        for o in opens:
            if o[1] < v0 + 0.6 * mm:
                outer += [(o[0], v0), (o[0], o[3] - 0.5 * mm), (o[0] + 0.5 * mm, o[3]), (o[2] - 0.5 * mm, o[3]), (o[2], o[3] - 0.5 * mm), (o[2], v0)]
            else:
                holes.append(rrect(*o, 0.6 * mm, 4))
        K.add(BEZEL, prism(outer, w0, w1, holes=holes, c=c))
    wa_ = wr - 0.02 * mm
    if s['plate']:                                           # a face plate: the bezel's flange behind it, its surround in front of it
        wa_, wr = s['plate'][0] - 0.03 * mm, s['plate'][1] + 0.08 * mm
    plate(bu, bv0, bv1, wf, wa_, 0.2 * mm)
    pv0 = (below[-1]['v1'] + 0.06 * mm) if below else s['frame_v0'] - 0.5 * mm
    pv1 = (above[0]['v0'] - 0.06 * mm) if above else s['frame_v1'] + 0.5 * mm
    if lip > wr + 0.3 * mm:
        plate(W2 + 1.1 * mm, pv0, pv1, wr - 0.05 * mm, lip, 0.18 * mm)
    head = screw(SCREW, 2.6 * mm, 0.9 * mm)
    s['screws'] = []
    for r in [r_ for r_ in below[-1:] + above[:1] if any(r_ is q for q in behind)]:
        vv = min(max((r['v0'] + r['v1']) / 2, bv0 + 1.7 * mm), bv1 - 1.7 * mm)
        vv = vv if r in above else min(vv, -g - t - 1.5 * mm)
        vv = max(vv, H + g + t + 1.6 * mm) if r in above else vv
        for sd in (-1, 1):
            K.add(SCREW, head, frame((sd * (W2 - 0.2 * mm), vv, wf), (-1, 0, 0), (0, 1, 0)))
            s['screws'].append((sd * (W2 - 0.2 * mm), vv))
    # --- light pipes in the web between two ports (two a port)
    if len(ports) > 1 and lip > wr + 0.3 * mm:
        vw = (opens[0][3] + opens[1][1]) / 2
        for uu in (-8.4 * mm, -5.8 * mm, 5.8 * mm, 8.4 * mm):
            K.box(PIPE, (uu - 0.8 * mm, vw - 0.5 * mm, lip - 0.3 * mm), (uu + 0.8 * mm, vw + 0.5 * mm, lip + 0.3 * mm), 0.12 * mm)
    # --- riding heat sink on the top port, two spring clips over it
    if s.get('sink_room', 0) > 4.0 * mm:
        yb = H + g + t + 0.02 * mm
        hb, hf = 1.0 * mm, min(3.0 * mm, s['sink_room'] - 1.6 * mm)
        su, w0, w1 = W2 - 1.9 * mm, -D + 8.2 * mm, wf - 10.0 * mm
        K.box(SINK, (-su, yb, w0), (su, yb + hb, w1), 0.2 * mm)
        nf = 11
        for i in range(nf):
            uu = (i - (nf - 1) / 2) * (2 * su - 0.5 * mm) / (nf - 1)
            K.box(SINK, (uu - 0.24 * mm, yb + hb - 0.05 * mm, w0), (uu + 0.24 * mm, yb + hb + hf, w1), 0.1 * mm)
        ct = 0.25 * mm
        path = bend([(-uo - 0.05 * mm, H - 2.2 * mm), (-uo - 0.05 * mm, yb + hb + hf + 0.05 * mm), (uo + 0.05 * mm, yb + hb + hf + 0.05 * mm), (uo + 0.05 * mm, H - 2.2 * mm)], 0.8 * mm, 5)
        for wc in (w0 + 0.22 * (w1 - w0), w0 + 0.78 * (w1 - w0)):
            K.add(SPRING, sheet(path, -ct, wc - 0.8 * mm, wc + 0.8 * mm))
            for sd in (-1, 1):                               # the lanced tab each clip end hooks under
                K.box(CAGE, (sd * uo, H - 3.0 * mm, wc - 1.3 * mm), (sd * (uo + 0.55 * mm), H - 2.2 * mm, wc + 1.3 * mm), 0.1 * mm)
    K.pop()


def build_module(s, j):
    """The module in port j of a stack, in the port's frame (v from the port box's underside)."""
    m, pv = s['mods'][j], s['ports'][j][0]
    nu = m['u'] + 0.2 * mm
    v0, v1 = m['bot'] - 0.2 * mm, m['top'] + 0.25 * mm
    wb = m['face_w'] + 0.3 * mm                              # the shells end here: over the old nose and its port face
    wfr = wb + 6.1 * mm                                      # the new nose's front
    lip = s['frame_w'] + 0.35 * mm
    vm = (v0 + v1) / 2
    pc = m['port_v']
    K.push(s['M'] @ frame((0, pv, 0)))
    K.box(SHELL, (-nu, v0, -0.5 * mm), (nu, vm + 0.02 * mm, wb), 0.3 * mm)
    K.box(SHELL, (-nu, vm - 0.02 * mm, -0.5 * mm), (nu, v1, wb), 0.3 * mm)
    K.box(POLY, (-nu + 0.45 * mm, v0 + 0.45 * mm, wb - 0.2 * mm), (nu - 0.45 * mm, v1 - 0.45 * mm, wb + 0.32 * mm), 0.05 * mm)
    mpo = [(-6.15, pc / mm - 2.5), (6.15, pc / mm - 2.5), (6.15, pc / mm + 2.5), (1.6, pc / mm + 2.5), (1.6, pc / mm + 3.3), (-1.6, pc / mm + 3.3),
           (-1.6, pc / mm + 2.5), (-6.15, pc / mm + 2.5)]
    mpo = np.array(mpo) * mm
    slots = slot_row(-8.6 * mm, 8.6 * mm, v1 - 1.75 * mm, 2.4 * mm, 1.1 * mm, 5) if v1 - (pc + 3.3 * mm) > 2.9 * mm else []
    K.add(SHELL, prism(rrect(-nu, v0, nu, v1, 0.9 * mm), wb + 0.3 * mm, wfr, holes=[mpo] + slots, c=0.25 * mm))
    # in the receptacle: the ferrule with its guide pins and fibre row, the adapter's two latch arms
    K.box(FERR, (-3.2 * mm, pc - 1.25 * mm, wb + 0.3 * mm), (3.2 * mm, pc + 1.25 * mm, wb + 3.3 * mm), 0.15 * mm)
    K.box(PIPE, (-1.9 * mm, pc - 0.13 * mm, wb + 3.25 * mm), (1.9 * mm, pc + 0.13 * mm, wb + 3.36 * mm), 0.02 * mm)
    pin = lathe([(0.0, 0.35 * mm), (1.5 * mm, 0.35 * mm), (1.8 * mm, 0.2 * mm)], 24)
    for sd in (-1, 1):
        K.add(SCREW, pin, frame((sd * 2.3 * mm, pc, wb + 3.3 * mm)))
        K.box(POLY, (sd * 4.7 * mm, pc - 1.7 * mm, wb + 0.3 * mm), (sd * 5.6 * mm, pc + 1.7 * mm, wb + 4.6 * mm), 0.15 * mm)
    # the top: a blank label plate, two screws
    w_out = max(lip, 0.0) + 0.8 * mm
    K.box(LABEL, (-8.2 * mm, v1 - 0.02 * mm, w_out), (8.2 * mm, v1 + 0.12 * mm, wfr - 4.6 * mm), 0.04 * mm)
    hd = screw(SCREW, 1.9 * mm, 0.32 * mm)
    for sd in (-1, 1):
        K.add(SCREW, hd, frame((sd * 9.3 * mm, v1, wfr - 2.4 * mm), (1, 0, 0), (0, 0, -1)))
    # the bail: a yoke round the nose on two pivot pins, crossing below the receptacle; the pull tab on it
    b = m['bail'] or {'u': nu + 1.2 * mm, 'v0': v0 + 2.7 * mm, 'v1': v0 + 3.9 * mm, 'w1': 0.0}
    yu, y0, y1 = b['u'] + 0.3 * mm, b['v0'] - 0.15 * mm, b['v1'] + 0.25 * mm
    y1 = min(y1, pc - 2.6 * mm)
    wa, wy = lip + 0.12 * mm, wfr + 2.4 * mm
    if s['gang']:                                            # no room beside the nose: the tab's root is a lug on the face, under the receptacle
        K.box(TAB, (-4.4 * mm, y0, wfr - 0.3 * mm), (4.4 * mm, y1, wy), 0.3 * mm)
    else:
        outer = [(-yu, -wa), (-nu - 0.06 * mm, -wa), (-nu - 0.06 * mm, -(wfr + 0.25 * mm)), (nu + 0.06 * mm, -(wfr + 0.25 * mm)), (nu + 0.06 * mm, -wa), (yu, -wa)]
        outer += [tuple(p) for p in bend([(yu, -wa), (yu, -wy), (-yu, -wy), (-yu, -wa)], 1.4 * mm, 5)[1:-1]]
        K.add(TAB, prism(outer, y0, y1, c=0.22 * mm), frame((0, 0, 0), (1, 0, 0), (0, 0, -1)))
        pivot = lathe([(0.0, 1.0 * mm), (0.35 * mm, 1.0 * mm), (0.5 * mm, 0.8 * mm), (0.5 * mm, 0.4 * mm), (0.3 * mm, 0.35 * mm)], 24)
        for sd in (-1, 1):
            K.add(SCREW, pivot, along((sd * yu, (y0 + y1) / 2, wa + 2.4 * mm), (sd, 0, 0)))
    a = rad(8.0)
    K.push(frame((0, (y0 + y1) / 2, wy - 0.5 * mm), (1, 0, 0), (0, sin(a), cos(a))))
    tab = [(-4.0, 0.0), (4.0, 0.0), (4.0, 6.0), (6.5, 9.5)]
    tab += [(3.5 + 3.0 * cos(q), 18.0 + 3.0 * sin(q)) for q in np.linspace(0, pi / 2, 7)]
    tab += [(-3.5 + 3.0 * cos(q), 18.0 + 3.0 * sin(q)) for q in np.linspace(pi / 2, pi, 7)]
    tab += [(-6.5, 9.5), (-4.0, 6.0)]
    th = min(0.55 * mm, (y1 - y0) / 2 - 0.1 * mm)
    K.add(TAB, prism(np.array(tab) * mm, -th, th, holes=[rrect(-3.6 * mm, 11.4 * mm, 3.6 * mm, 17.4 * mm, 1.75 * mm, 8)], c=0.2 * mm))
    for q in (18.6, 19.6):
        K.box(TAB, (-4.2 * mm, q * mm, -th - 0.3 * mm), (4.2 * mm, (q + 0.5) * mm, -th + 0.05 * mm), 0.12 * mm)
    K.pop()
    K.pop()
    return {'nose_front_w': wfr, 'tab_reach_w': wy + 21.0 * mm}


# ---------------------------------------------------------------------------------------------------------------------
# assembly: find the stand-ins, build over them
# ---------------------------------------------------------------------------------------------------------------------
if not EXPLODE_GLB.exists() or not EXPLODE_JSON.exists():
    refuse(f'{EXPLODE_GLB.name} or its .json is missing')
T = Tray(EXPLODE_GLB)
MOVES = {g: tuple(v) for g, v in json.loads(EXPLODE_JSON.read_text(encoding='utf-8'))['moves_m'].items()}
STATIC = sorted(g for g, v in MOVES.items() if not any(v))
FILE_OF = lambda g: 'static' if g in STATIC else g           # the GLB a take-apart group's pieces go to
HD_TRIS = glb_triangles(HD_GLB) if HD_GLB.exists() else None
if HD_TRIS is not None and HD_TRIS != T.tris:
    FAIL.append(f'{EXPLODE_GLB.name} has {T.tris} triangles, {HD_GLB.name} {HD_TRIS}: not the same model')
say(ACCEL, 'tray read:', len(T.objs), 'objects,', T.tris, 'triangles, groups', T.groups, 'static', STATIC, f'({time.time() - T0:.1f} s)')
VIEWS = {}                                                   # name -> dict(loc, tgt, fov[, apart])
INFO = {}                                                    # per kind: what was found (for kit.json)


def view(name, loc, tgt, fov=30.0, **kw):
    VIEWS[name] = dict(loc=[float(v) for v in loc], tgt=[float(v) for v in tgt], fov=fov, **kw)


def boxes_of(items, d=0.00005):
    return [grow(it['lo'], it['hi'], d) for it in items]


def assemble_osfp():
    stacks = find_osfp(T)
    INFO['osfp'] = {'stacks': len(stacks), 'ports': sum(len(s['cages']) for s in stacks)}
    for i, s in enumerate(stacks):
        H = s['ports'][-1][1]
        # the room over the top for a riding heat sink: rays up from the old box's top
        room = 6.0 * mm
        for uu in (-0.8, 0.0, 0.8):
            for ww in (-0.8, -0.5, -0.2):
                p = (s['M'] @ np.array([uu * s['W2'], H + 0.3 * mm, ww * s['D'], 1.0]))[:3]
                hit = T.ray(p, (0, 1, 0), 0.02)
                if hit:
                    room = min(room, hit[1] + 0.3 * mm - GAP - SHEET)
        s['sink_room'] = room
        tag = f'{"front" if s["front"] else "rear"} x={s["x"] * 1000:+.0f} mm'
        std = s['cages'] + s['extras']
        K.piece('osfp-cage', f'OSFP cage, {len(s["cages"])} port{"s" if len(s["cages"]) > 1 else ""}, {tag}', s['group'],
                'stamped cage with vents, side covers, EMI finger band, die-cast bezel with screws, light pipes' + (', riding heat sink with clips' if room > 4 * mm else ''),
                replaces=[T.ref(it) for it in std], encloses=boxes_of(std),
                may_enter=boxes_of([r['it'] for r in s['rails']] + [e for m in s['mods'] for e in [m['nose']] + m['extras']] + (s['plate'][2] if s['plate'] else [])),
                measured={'mouth_origin': r5l(s['M'][:3, 3]), 'box_half_width': r5(s['W2']), 'box_depth': r5(s['D']), 'ports_v': [r5l(p) for p in s['ports']],
                          'old_side_plates_reach_u': r5(s['fin_u']), 'old_frames_reach_w': r5(s['frame_w']), 'rails': [[r5(r['v0']), r5(r['v1']), r5(r['w'])] for r in s['rails']],
                          'tube_behind_v': r5l(s['blocked']) if s['blocked'] else None, 'room_over_top': r5(room)},
                chosen={'sheet': SHEET, 'gap_to_old_box': GAP, 'finger_pitch': 0.0016, 'vent_hole': 0.0015})
        cage_piece = K.cur
        if s['gang']:
            K.pieces.pop()
            cage_piece = None
            NOTES.append(f'OSFP cage, {tag}: ganged with its neighbour (no gap between the boxes); the cage shell is not built, only the module')
        else:
            build_cage(s, tag)
        for j in range(len(s['cages'])):
            m = s['mods'][j]
            mstd = [m['nose']] + m['extras']
            inh = []
            for r in s['rails']:
                pv = s['ports'][j][0]
                if r['v0'] < pv + m['v0'] < r['v1']:
                    inh.append(f'the old nose already stands {1000 * (r["v1"] - pv - m["v0"]):.1f} mm inside the front rail below it; the new nose encloses the old one and does the same')
            K.piece('osfp-module', f'OSFP module nose, {tag}, port {j + 1}', s['group'],
                    'two-part shell, MPO receptacle with ferrule and guide pins, air inlets, blank label, bail yoke on pivots, pull tab',
                    replaces=[T.ref(it) for it in mstd], encloses=boxes_of(mstd), may_enter=boxes_of([r['it'] for r in s['rails']] + std), rides=cage_piece['name'] if cage_piece else None,
                    measured={'old_nose_half_width': r5(m['u']), 'old_nose_v': [r5(m['v0']), r5(m['v1'])], 'old_nose_front_w': r5(m['w1']), 'old_port_face_w': r5(m['face_w']),
                              'old_bail': {k: r5(v) for k, v in m['bail'].items()} if m['bail'] else None, 'old_label_top_v': r5(m['top'])},
                    chosen={'nose_beyond_old_port_face': 0.0064, 'pull_tab_length': 0.021}, inherited=inh)
            build_module(s, j)
    if stacks:
        s = max(stacks, key=lambda q: (q['front'], -q['x']))                       # the views: the stack nearest the app's part view
        sg = 1.0 if s['front'] else -1.0
        o = s['M'][:3, 3]
        H = s['ports'][-1][1]
        view('osfp_close', (o[0] + 0.075, o[1] + H / 2 + 0.07, o[2] + sg * 0.115), (o[0] - 0.004, o[1] + H / 2, o[2] - sg * 0.008), 30)
        view('osfp_face', (o[0] + 0.022, o[1] + H / 2 + 0.018, o[2] + sg * 0.095), (o[0], o[1] + H / 2, o[2] + sg * 0.01), 26)
        view('osfp_inside', (o[0] + 0.07, o[1] + H + 0.075, o[2] - sg * 0.12), (o[0], o[1] + H / 2, o[2] - sg * 0.02), 30)
        view('osfp_apart', (o[0] + 0.10, o[1] + H / 2 + 0.10, o[2] + sg * 0.13), (o[0], o[1] + H / 2, o[2] - sg * 0.01), 34, apart=True, follow=s['group'])
    return stacks


if want('osfp'):
    assemble_osfp()


# ---------------------------------------------------------------------------------------------------------------------
# the rack busbar clip
# ---------------------------------------------------------------------------------------------------------------------
def floor_under(x, z, y_from):
    """the first surface under a point (the chassis floor's top under the clip)"""
    h = T.ray((x, y_from, z), (0, -1, 0), 0.2)
    return float(h[0][1]) if h is not None else None


def assemble_clip():
    """Vera Rubin: four bare copper plates behind the power board. GB200/GB300: a polymer block with two columns of
    square copper fingers. Either way: a housing over the block, a finger row either side of the slot, guards."""
    plates = T.find(col='copper', size=(4.5 * mm, 23 * mm, 26 * mm))
    block = [b for b in T.find(col='clip', size=(50 * mm, 20 * mm, 30 * mm))]
    bars = T.find(col='copper', size=(2.7 * mm, 2.6 * mm, None))
    bars = [b for b in bars if 0.015 < b['hi'][2] - b['lo'][2] < 0.03]
    if plates and not block:
        core, old_f, mode = plates, [], 'plates'
    elif block and bars:
        core, old_f, mode = block, bars, 'fingers'
    else:
        NOTES.append('no rack busbar clip found (no bare copper plates, no clip block with fingers): none built')
        return
    backs = [b for b in T.find(col='copper', size=(1.4 * mm, None, 8 * mm)) if b['hi'][1] - b['lo'][1] > 0.02] if mode == 'fingers' else []
    lo = np.min([c['lo'] for c in core], axis=0)
    hi = np.max([c['hi'] for c in core], axis=0)
    xc, zf = float(lo[0] + hi[0]) / 2, float(hi[2])
    yfl = floor_under(xc + 0.018, zf - 0.004, float(lo[1]) - 0.0001)
    if yfl is None or lo[1] - yfl > 0.012:
        NOTES.append('bus clip: no chassis floor found under it; the housing is not built')
        return
    group = T.objs[core[0]['obj']]['group']
    M = facing((xc, yfl, zf), False)                         # u = -x, v up from the floor, w to the rear
    clo, chi = to_local(M, lo, hi)
    cu, cv1, cw1 = float(chi[0]), float(chi[1]), float(chi[2])
    if mode == 'plates':
        fu, fwu, fh, pitch = 4.4 * mm, 3.1 * mm, 2.3 * mm, 3.0 * mm
        n = int((chi[1] - clo[1]) / pitch)
        fv = [float(clo[1] + chi[1]) / 2 + (i - (n - 1) / 2) * pitch for i in range(n)]
        w_root, w_bar, hu, hv1 = cw1 + 0.6 * mm, cw1 + 0.6 * mm + 13 * mm, cu + 3.8 * mm, cv1 + 2.5 * mm
        hw0, hw1 = -0.5 * mm, cw1 + 0.6 * mm
        back_w0 = hw1 - 0.6 * mm
    else:
        fl = [to_local(M, b['lo'], b['hi']) for b in old_f]
        fu = float(np.mean([abs((a[0] + b[0]) / 2) for a, b in fl]))
        fwu = float(fl[0][1][0] - fl[0][0][0]) + 0.5 * mm
        fh = float(fl[0][1][1] - fl[0][0][1]) + 0.4 * mm
        fv = sorted({round(float(a[1] + b[1]) / 2, 5) for a, b in fl})
        w_root, w_bar = float(min(a[2] for a, b in fl)), float(max(b[2] for a, b in fl)) + 0.3 * mm
        hu, hv1, hw0, hw1 = cu + 0.4 * mm, cv1 + 0.4 * mm, -0.4 * mm, cw1 + 0.4 * mm
        bl = [to_local(M, b['lo'], b['hi']) for b in backs]
        back_w0 = float(min([hw1 - 0.6 * mm] + [a[2] - 0.5 * mm for a, b in bl]))
        hw1 = max(hw1, float(max([hw1] + [b[2] + 0.3 * mm for a, b in bl])))
        w_root = min(w_root, hw1 - 0.3 * mm)
    tip = w_bar + 4.6 * mm
    ch_u0, ch_u1 = fu + fwu / 2 + 0.25 * mm, fu + fwu / 2 + 3.2 * mm
    fv0, fv1 = min(fv) - fh / 2 - 1.6 * mm, max(fv) + fh / 2 + 1.6 * mm
    if mode == 'fingers' and bl:                             # the old backing plates stand taller than the finger rows
        fv0, fv1 = min(fv0, float(min(a[1] for a, b in bl)) - 0.4 * mm), max(fv1, float(max(b[1] for a, b in bl)) + 0.4 * mm)
    std = core + old_f + backs
    pc = K.piece('bus-clip', 'Rack busbar clip', group,
                 'moulded housing over the old block, two rows of silver-plated spring fingers either side of the busbar slot, guard cheeks, floor ears with screws'
                 + (', copper tails screwed to the power board' if mode == 'plates' else ', cable collars'),
                 replaces=[T.ref(it) for it in std], encloses=boxes_of(std),
                 measured={'origin_floor_under_clip': r5l(M[:3, 3]), 'old_core_half_width': r5(cu), 'old_core_top_over_floor': r5(cv1), 'old_core_depth': r5(cw1),
                           'old_finger_columns_u': r5(fu) if mode == 'fingers' else None, 'old_finger_heights_v': r5l(fv) if mode == 'fingers' else None},
                 chosen={'slot_between_contact_bumps': 0.0026, 'finger_tip_beyond_bar': 0.0046, 'finger_columns_u': None if mode == 'fingers' else r5(fu),
                         'fingers_per_row': None if mode == 'fingers' else len(fv), 'representative': 'Open Rack V3 pattern; no public drawing of this tray\'s clip'})
    K.push(M)
    y0 = 0.06 * mm if mode == 'plates' else max(0.06 * mm, float(clo[1]) - 0.2 * mm)      # on the floor, or round the old block where that stands higher
    K.box(HOUS, (-hu, y0, hw0), (hu, hv1, hw1), 0.8 * mm)
    for uu in np.linspace(-hu + 4 * mm, hu - 4 * mm, 5):     # stiffening ribs along the top
        K.box(HOUS, (uu - 0.6 * mm, hv1 - 0.1 * mm, hw0 + 2.5 * mm), (uu + 0.6 * mm, hv1 + 0.9 * mm, hw1 - 6 * mm), 0.25 * mm)
    for sd in (-1, 1):
        # the finger root block and the guard cheek behind it, one moulding each side of the slot
        K.box(HOUS, (sd * 2.75 * mm, max(y0, fv0), back_w0), (sd * ch_u1, fv1, hw1 + 1.3 * mm), 0.4 * mm)
        cheek = [(ch_u0, hw1 + 0.9 * mm), (ch_u1, hw1 + 0.9 * mm), (ch_u1, tip - 3.4 * mm), (ch_u1 - 1.6 * mm, tip - 0.8 * mm), (ch_u0 + 0.5 * mm, tip - 0.8 * mm), (ch_u0, tip - 1.6 * mm)]
        K.add(HOUS, prism([(sd * a, -b) for a, b in cheek], fv0, fv1, c=0.35 * mm), frame((0, 0, 0), (1, 0, 0), (0, 0, -1)))
        # the fingers: a beam from the root block, a contact bump toward the slot, a flared tip
        ui, uo_ = fu - fwu / 2, fu + fwu / 2
        bump = 1.3 * mm                                      # the contact bumps stand this far from the slot's middle
        b_hi, b_lo = w_bar - 0.4 * mm, w_bar - 9.4 * mm
        prof = [(uo_, w_root), (uo_, w_bar), (uo_ - 0.5 * mm, tip - 0.6 * mm), (uo_ - 1.0 * mm, tip), (ui + 0.6 * mm, tip), (ui + 0.25 * mm, tip - 0.8 * mm), (ui, b_hi + 0.3 * mm)]
        prof += [(ui - (ui - bump) * sin(pi * q) ** 1.5, b_hi - (b_hi - b_lo) * q) for q in np.linspace(0.06, 0.94, 11)]
        prof += [(ui, b_lo - 0.3 * mm), (ui, w_root)]
        beam = prism([(sd * a, -b) for a, b in prof], -fh / 2, fh / 2, c=0.18 * mm)
        for vv in fv:
            K.add(SILVER, beam, frame((0, vv, 0), (1, 0, 0), (0, 0, -1)))
        # floor ear and its screw
        # what the ear stands on (the floor, or a board on it) and what already stands there (an old screw: the ear goes over it)
        e0_, e1_ = (1.5 * mm, 9.8 * mm) if mode == 'plates' else (2.6 * mm, 10.8 * mm)
        hs = [h[0][1] - yfl for h in (T.ray((M @ np.array([sd * (hu + 4.6 * mm + du), 0.009, (e0_ + e1_) / 2 + dw, 1.0]))[:3], (0, -1, 0), 0.03) for du in (-3 * mm, 0.0, 3 * mm) for dw in (-3.4 * mm, 0.0, 3.4 * mm)) if h is not None]
        ve = (float(min(hs)) if hs else 0.0) + 0.06 * mm
        vt = max(ve + 2.9 * mm, (float(max(hs)) if hs else 0.0) + 0.35 * mm)
        # no wider than the room beside the housing (GB200/GB300: a signal connector stands 7.6 mm away)
        wall = T.ray((M @ np.array([sd * (hu + 0.5 * mm), vt + 0.6 * mm, (e0_ + e1_) / 2, 1.0]))[:3], M[:3, 0] * sd, 0.012)
        eu = min(hu + 8.4 * mm, hu + 0.5 * mm + wall[1] - 0.55 * mm) if wall is not None else hu + 8.4 * mm
        K.box(HOUS, (sd * (hu - 1 * mm), ve, e0_), (sd * eu, vt, e1_), 0.5 * mm)
        K.add(SCREW, screw(SCREW, min(4.6 * mm, eu - hu - 1.2 * mm), 1.6 * mm), frame((sd * (hu + eu) / 2, vt, (e0_ + e1_) / 2), (1, 0, 0), (0, 0, -1)))
        pc['may_enter'].append(to_site(M, (min(sd * (hu - 1 * mm), sd * (eu + 1 * mm)), ve - 2.5 * mm, e0_ - 1 * mm), (max(sd * (hu - 1 * mm), sd * (eu + 1 * mm)), vt, e1_ + 1 * mm)))
    K.pop()
    site = lambda q: (M @ np.array([q[0], q[1], q[2], 1.0]))[:3]
    INFO['clip'] = {'mode': mode, 'fingers': 2 * len(fv)}
    if mode == 'plates':
        # the busbar landing: a copper tail each side from the housing onto the power board, two screws each
        land = T.ray(site((7.5 * mm, cv1, -12 * mm)), (0, -1, 0), 0.05)
        if land is not None and 2 * mm < land[0][1] - yfl < 14 * mm:
            vb = float(land[0][1] - yfl) + 0.05 * mm
            edge = -4 * mm
            for q in np.linspace(-3, -14, 23):               # where the board begins, walking in from the housing
                h = T.ray(site((7.5 * mm, cv1, q * mm)), (0, -1, 0), 0.05)
                if h is not None and abs(h[0][1] - yfl - vb) < 0.3 * mm:
                    edge = q * mm
                    break
            pc['measured'].update({'board_top_over_floor': r5(vb), 'board_edge_w': r5(edge)})
            pc['may_enter'].append(grow(site((-14 * mm, vb - 4 * mm, edge - 14 * mm)), site((14 * mm, vb, edge)), 0.0))
            pc['may_enter'][-1] = (np.minimum(*pc['may_enter'][-1]), np.maximum(*pc['may_enter'][-1]))
            K.push(M)
            w_end = edge - 12.6 * mm
            for sd in (-1, 1):
                K.box(COPPER, (sd * 3.2 * mm, vb, w_end), (sd * 12.2 * mm, vb + 2.0 * mm, hw0 + 1.0 * mm), 0.3 * mm)
                for ww in (edge - 3.4 * mm, edge - 9.2 * mm):
                    K.add(SCREW, lathe([(0.0, 2.6 * mm), (0.45 * mm, 2.6 * mm), (0.55 * mm, 2.35 * mm)], 32), frame((sd * 7.7 * mm, vb + 2.0 * mm, ww), (1, 0, 0), (0, 0, -1)))
                    K.add(SCREW, screw(SCREW, 3.8 * mm, 1.4 * mm), frame((sd * 7.7 * mm, vb + 2.5 * mm, ww), (1, 0, 0), (0, 0, -1)))
            K.box(HOUS, (-0.7 * mm, vb, edge - 9 * mm), (0.7 * mm, vb + 5.2 * mm, hw0 + 0.6 * mm), 0.25 * mm)
            K.pop()
        else:
            NOTES.append('bus clip: no board found ahead of the clip for the copper tails; none built')
    else:
        cables = [c for k, o in enumerate(T.objs) if 'Busbar' in o['mat'] for c in T.islands(k)]
        K.push(M)
        for c in cables:
            a, b = to_local(M, c['lo'], c['hi'])
            if a[2] > 2 * mm or b[2] < -1 * mm or b[0] - a[0] > 0.03:
                continue
            ob = T.objs[c['obj']]
            q = (ob['V'] - M[:3, 3]) @ M[:3, :3]             # the cable's section where it leaves the housing
            q = q[(np.abs(q[:, 2] - hw0) < 3 * mm) & (np.abs(q[:, 0] - (a[0] + b[0]) / 2) < 0.02) & (q[:, 1] > 0) & (q[:, 1] < hv1)]
            if len(q) < 6:
                continue
            cu_, cv_, r = float(q[:, 0].min() + q[:, 0].max()) / 2, float(q[:, 1].min() + q[:, 1].max()) / 2, float(q[:, 1].max() - q[:, 1].min()) / 2
            if abs(cu_) > hu or r > 6 * mm:
                continue
            pc['may_enter'].append(grow(c['lo'], c['hi'], 0.0))
            K.add(HOUS, lathe([(0.2 * mm, r + 2.0 * mm), (1.6 * mm, r + 2.0 * mm), (1.9 * mm, r + 1.4 * mm), (3.6 * mm, r + 1.4 * mm), (4.2 * mm, r + 0.7 * mm)], 32), along((cu_, cv_, hw0), (0, 0, -1)))
        K.pop()
    o = M[:3, 3]
    view('clip_close', (o[0] + 0.085, o[1] + 0.085, o[2] - 0.135), (o[0], o[1] + 0.014, o[2] - 0.022), 30)
    view('clip_rear', (o[0] + 0.02, o[1] + 0.05, o[2] - 0.17), (o[0], o[1] + 0.015, o[2] - 0.03), 26)
    view('clip_inside', (o[0] + 0.06, o[1] + 0.10, o[2] + 0.11), (o[0], o[1] + 0.012, o[2] - 0.015), 30)


# ---------------------------------------------------------------------------------------------------------------------
# the rear blind-mate signal connectors
# ---------------------------------------------------------------------------------------------------------------------
def assemble_nv():
    shells = [c for c in T.find(col='galv', size=(50 * mm, None, None)) if 0.018 < c['hi'][1] - c['lo'][1] < 0.028 and 0.022 < c['hi'][2] - c['lo'][2] < 0.036]
    pins = T.find(col='nickel', size=(2.3 * mm, 2.4 * mm, 7 * mm), tol=0.3 * mm)
    INFO['nv'] = {'connectors': len(shells)}
    first = None
    for sh in shells:
        ctr = (sh['lo'] + sh['hi']) / 2
        mine = [p for p in pins if abs((p['lo'][0] + p['hi'][0]) / 2 - ctr[0]) < 0.027 and abs((p['lo'][1] + p['hi'][1]) / 2 - ctr[1]) < 0.012]
        if len(mine) != 2:
            NOTES.append(f'connector shell at {r5l(ctr)} has {len(mine)} guide pins, not 2: left alone')
            continue
        rear = np.mean([(p['lo'][2] + p['hi'][2]) / 2 for p in mine]) < ctr[2]            # the guide pins stand on the mating face
        M = facing((float(ctr[0]), float(sh['lo'][1]), float(sh['lo'][2] if rear else sh['hi'][2])), not rear)
        U, Hh, Dd = float(sh['hi'][0] - sh['lo'][0]) / 2, float(sh['hi'][1] - sh['lo'][1]), float(sh['hi'][2] - sh['lo'][2])
        zlo, zhi = to_site(M, (-U - 7.5 * mm, -0.6 * mm, -Dd - 2.0 * mm), (U + 7.5 * mm, Hh + 1.2 * mm, 7 * mm))
        extras = []
        for k, o in enumerate(T.objs):
            if np.any(o['hi'] < zlo) or np.any(o['lo'] > zhi):
                continue
            for it in T.islands(k):
                if it is sh or np.any(it['lo'] < zlo - 1e-6) or np.any(it['hi'] > zhi + 1e-6):
                    continue
                a, b = to_local(M, it['lo'], it['hi'])
                extras.append(dict(it, llo=a, lhi=b))
        body = [e for e in extras if max(-e['llo'][0], e['lhi'][0]) <= U + 0.3 * mm]
        side = [e for e in extras if max(-e['llo'][0], e['lhi'][0]) > U + 0.3 * mm]        # the board screws beside the shell
        top = max([Hh] + [float(e['lhi'][1]) for e in body]) + 0.35 * mm
        face = max([0.0] + [float(e['lhi'][2]) for e in body if e['lhi'][2] < 1.5 * mm]) + 0.3 * mm
        inner = min([-Dd - 0.1 * mm] + [float(e['llo'][2]) for e in body]) - 0.3 * mm      # the shell's end toward the board: over the old details there
        pl = [to_local(M, p['lo'], p['hi']) for p in mine]
        tag = f'x={ctr[0] * 1000:+.0f} mm'
        std = [sh] + extras
        group = T.objs[sh['obj']]['group']
        K.piece('nv-header', f'Rear signal connector, {tag}', group,
                'die-cast shell, shroud round a field of signal pin pairs with ground shields, two bullet-nosed guide posts, board ears with screws, blank label',
                replaces=[T.ref(it) for it in std], encloses=boxes_of(std), may_enter=[to_site(M, (-U - 8 * mm, -1.5 * mm, -Dd - 3 * mm), (U + 8 * mm, Hh + 1.5 * mm, 6 * mm))],
                measured={'mating_face_origin': r5l(M[:3, 3]), 'shell_half_width': r5(U), 'shell_height': r5(Hh), 'shell_depth': r5(Dd),
                          'guide_pins_u_v': [[r5((a[0] + b[0]) / 2), r5((a[1] + b[1]) / 2)] for a, b in pl], 'old_top_detail_v': r5(top - 0.35 * mm)},
                chosen={'shroud_depth': 0.0047, 'pair_pitch': 0.0021, 'representative': 'a shrouded backplane header; the real cartridge is not public'})
        K.push(M)
        e0 = 0.4 * mm
        K.box(DIE, (-U - e0, -e0, inner), (U + e0, top, face), 0.6 * mm)
        fu_ = U - 7.5 * mm                                   # half width of the pin field
        fv0_, fv1_ = 3.2 * mm, Hh - 3.2 * mm
        K.add(DIE, prism(rrect(-U - e0, -e0, U + e0, top, 1.0 * mm), face - 0.05 * mm, face + 4.7 * mm, holes=[rrect(-fu_, fv0_, fu_, fv1_, 0.8 * mm, 4)], c=0.3 * mm))
        K.box(POLY, (-fu_ - 0.3 * mm, fv0_ - 0.3 * mm, face - 0.1 * mm), (fu_ + 0.3 * mm, fv1_ + 0.3 * mm, face + 0.45 * mm), 0.05 * mm)
        rows = 4 if fv1_ - fv0_ > 14 * mm else 3
        cols = int((2 * fu_ - 2.4 * mm) / (2.1 * mm))
        blade = cbox(np.array([-0.16 * mm, -0.45 * mm, 0.0]), np.array([0.16 * mm, 0.45 * mm, 3.0 * mm]), 0.1 * mm)
        shield = sheet([(-1.0 * mm, -0.85 * mm), (-1.0 * mm, 0.8 * mm), (0.95 * mm, 0.8 * mm)], -0.18 * mm, 0.0, 3.5 * mm)
        for r in range(rows):
            vv = fv0_ + 2.1 * mm + r * (fv1_ - fv0_ - 4.2 * mm) / (rows - 1)
            for c in range(cols):
                uu = (c - (cols - 1) / 2) * 2.1 * mm
                for du in (-0.42 * mm, 0.42 * mm):
                    K.add(GOLD, blade, frame((uu + du, vv, face + 0.4 * mm)))
                K.add(SHIELD, shield, frame((uu, vv, face + 0.4 * mm)))
        post = lathe([(0.0, 2.3 * mm), (0.9 * mm, 2.3 * mm), (1.1 * mm, 1.55 * mm), (6.4 * mm, 1.55 * mm), (7.9 * mm, 1.15 * mm), (8.7 * mm, 0.5 * mm)], 32)
        for a, b in pl:
            K.add(SCREW, post, frame((float(a[0] + b[0]) / 2, float(a[1] + b[1]) / 2, face + 4.7 * mm)))
        # board ears round the old screws, with screws of their own; a blank label on top
        for sd in (-1, 1):
            es = [e for e in side if (e['llo'][0] + e['lhi'][0]) * sd > 0]
            if not es:
                continue
            a = np.min([e['llo'] for e in es], axis=0)
            b = np.max([e['lhi'] for e in es], axis=0)
            uo_ = float(max(-a[0], b[0])) + 0.5 * mm
            K.box(DIE, (sd * (U - 0.2 * mm), float(a[1]) + 0.02 * mm, float(a[2]) - 0.6 * mm), (sd * uo_, float(b[1]) + 0.3 * mm, float(b[2]) + 0.6 * mm), 0.4 * mm)
            K.add(SCREW, screw(SCREW, 4.4 * mm, 1.5 * mm), frame((sd * float((abs(a[0]) + abs(b[0])) / 2), float(b[1]) + 0.3 * mm, float(a[2] + b[2]) / 2), (1, 0, 0), (0, 0, -1)))
        K.box(LABEL, (-15 * mm, top - 0.02 * mm, -Dd * 0.62), (15 * mm, top + 0.1 * mm, -Dd * 0.62 + 4.4 * mm), 0.03 * mm)
        for su in (-1, 1):
            for wq in (-Dd + 2.6 * mm, -2.6 * mm):
                K.add(SCREW, screw(SCREW, 2.6 * mm, 0.5 * mm), frame((su * (U - 2.4 * mm), top, wq), (1, 0, 0), (0, 0, -1)))
        K.pop()
        if first is None or ctr[0] > first[0]:
            first = (float(ctr[0]), float(ctr[1]), float(M[2, 3]), -1.0 if rear else 1.0)
    if first:
        x, y, z, sg = first
        view('nv_close', (x + 0.075, y + 0.065, z + sg * 0.125), (x - 0.004, y, z - sg * 0.004), 30)
        view('nv_face', (x + 0.012, y + 0.02, z + sg * 0.105), (x, y, z), 28)


# ---------------------------------------------------------------------------------------------------------------------
# the cooling loop: quick-disconnect couplings, end caps, fittings round the cube joints, the manifold drops
# ---------------------------------------------------------------------------------------------------------------------
def compression_nut(r_tube, w0, room=1.0):
    """Hex nut and ferrule collar round a tube leaving along local +w from w0: [(material, solid)]. room: the free
    tube length this side may use; a short run gets a shorter nut without a collar, a very short one none."""
    af = 2 * r_tube + 4.4 * mm
    if room >= 6.2 * mm:
        return [(FIT, hexnut(af, w0, w0 + 4.6 * mm)), (FIT, lathe([(w0 + 4.5 * mm, r_tube + 0.95 * mm), (w0 + 5.3 * mm, r_tube + 0.95 * mm), (w0 + 6.0 * mm, r_tube + 0.3 * mm)], 24))]
    if room >= 2.4 * mm:
        return [(FIT, hexnut(af, w0, w0 + min(4.6 * mm, room - 0.2 * mm)))]
    return []


def tube_arm(c, d, grp):
    """Is there a tube leaving a joint at c along the horizontal direction d? A ray cast down onto where it would be;
    returns its radius or None."""
    up = 0.006
    p = np.array(c, dtype=float) + np.array(d, dtype=float) * 0.0078 + np.array([0, up, 0])
    hit = T.ray(p, (0, -1, 0), up + 0.001, group=grp, col='nickel')
    if hit is None:
        return None
    r = up - hit[1]
    return float(r) if 0.002 < r < 0.0033 else None


def qd_plug(Mz, feed_r, a0, a1, r1, a2, r2, feed):
    """A blind-mate coupling plug along local +w: the old collar (radius r1, from a0 to a1) and stub (r2, to a2) inside.
    feed: 'weld' (a bead onto a pipe of radius feed_r) or 'hose' (a crimp ferrule over a hose of radius feed_r)."""
    rn = r2 + 0.5 * mm
    rb = max(r1 + 0.5 * mm, rn + 1.3 * mm)
    af = 2 * rb + 0.6 * mm
    sg = SEG(2 * rb)
    hx = a0 + 0.46 * (a1 - a0)
    if feed == 'weld':
        K.add(FIT, lathe([(a0 - 2.4 * mm, feed_r + 0.35 * mm), (a0 - 1.5 * mm, feed_r + 1.0 * mm), (a0 - 0.5 * mm, feed_r + 1.25 * mm), (a0 + 0.1 * mm, feed_r + 0.9 * mm)], sg), Mz)
    else:
        rf = feed_r + 0.9 * mm
        K.add(FIT, lathe([(a0 - 11.0 * mm, rf - 0.5 * mm), (a0 - 10.4 * mm, rf), (a0 - 8.2 * mm, rf), (a0 - 7.9 * mm, rf - 0.35 * mm), (a0 - 6.9 * mm, rf - 0.35 * mm), (a0 - 6.6 * mm, rf), (a0 - 4.4 * mm, rf),
                          (a0 - 4.1 * mm, rf - 0.35 * mm), (a0 - 3.1 * mm, rf - 0.35 * mm), (a0 - 2.8 * mm, rf), (a0 - 1.0 * mm, rf), (a0 - 0.6 * mm, rf + 0.8 * mm), (a0 + 0.1 * mm, rf + 0.8 * mm)], sg), Mz)
    K.add(FIT, hexnut(af, a0, hx), Mz)
    K.add(FIT, lathe([(hx - 0.1 * mm, rb), (hx + 0.30 * (a1 - hx), rb), (hx + 0.34 * (a1 - hx), rb - 0.4 * mm), (hx + 0.50 * (a1 - hx), rb - 0.4 * mm), (hx + 0.54 * (a1 - hx), rb), (a1 + 0.1 * mm, rb),
                      (a1 + 0.7 * mm, rb - 0.6 * mm), (a1 + 0.7 * mm, rn + 0.5 * mm), (a1 + 1.4 * mm, rn), (a1 + 0.38 * (a2 - a1), rn), (a1 + 0.38 * (a2 - a1), rn - 0.55 * mm), (a1 + 0.50 * (a2 - a1), rn - 0.55 * mm),
                      (a1 + 0.50 * (a2 - a1), rn), (a2 - 0.2 * mm, rn), (a2 + 1.4 * mm, rn - 0.8 * mm), (a2 + 1.4 * mm, rn - 1.8 * mm), (a2 + 0.4 * mm, rn - 2.0 * mm), (a2 + 0.4 * mm, rn - 3.0 * mm),
                      (a2 + 1.0 * mm, rn - 3.2 * mm), (a2 + 1.0 * mm, 0.0)], sg), Mz)
    wo = a1 + 0.44 * (a2 - a1)
    K.add(SEAL, lathe([(wo + 0.62 * mm * cos(q), rn - 0.15 * mm + 0.62 * mm * sin(q)) for q in np.linspace(pi, 0, 9)], sg), Mz)
    return {'body_radius': r5(rb), 'nose_radius': r5(rn), 'hex_across_flats': r5(af)}


def assemble_cooling():
    cold = 'cold' if 'cold' in T.groups else None
    ctr = lambda it: (it['lo'] + it['hi']) / 2
    cubes = T.find(group=cold, col='nickel', size=(7 * mm, 7 * mm, 7 * mm), tol=0.2 * mm) if cold else []
    blocks = (T.find(group=cold, col='nickel', size=(13 * mm, 7 * mm, 7 * mm), tol=0.2 * mm) + T.find(group=cold, col='nickel', size=(7 * mm, 7 * mm, 13 * mm), tol=0.2 * mm)) if cold else []
    risers = [r for r in T.find(group=cold, col='nickel', size=(7 * mm, None, 7 * mm), tol=0.2 * mm) if 0.02 < r['hi'][1] - r['lo'][1] < 0.045] if cold else []
    mans = [m for m in T.find(group=cold, col='nickel', big=(None, None, 0.4)) if abs((m['hi'][0] - m['lo'][0]) - (m['hi'][1] - m['lo'][1])) < 0.3 * mm and m['hi'][0] - m['lo'][0] < 0.03] if cold else []
    INFO['cooling'] = {'cubes': len(cubes), 'plate_port_blocks': len(blocks), 'manifold_risers': len(risers), 'manifolds': len(mans)}
    dirs = {'+x': (1, 0, 0), '-x': (-1, 0, 0), '+z': (0, 0, 1), '-z': (0, 0, -1)}
    used, joints = set(), []
    hb = 4.4 * mm                                            # half size of a forged body round a 7 mm cube
    # --- first every joint and its body, so that each nut knows how much tube it has before the next body
    for bk in blocks:                                        # plate ports: the block on a plate's rim with the cube the branch ends in
        cb = [c for c in cubes if np.all(np.abs(ctr(c) - ctr(bk)) < 7.5 * mm)]
        used |= {id(c) for c in cb}
        std = [bk] + cb
        lo, hi = np.min([s_['lo'] for s_ in std], axis=0), np.max([s_['hi'] for s_ in std], axis=0)
        arms = {}
        for nm, d in dirs.items():
            end = (lo + hi) / 2 + np.array(d) * ((hi - lo) / 2 - 3.5 * mm)           # as if a 7 mm cube sat at that end
            r = tube_arm(end, d, cold)
            if r:
                arms[nm] = (end + np.array(d) * (3.5 * mm + 0.4 * mm), d, r)
        joints.append({'kind': 'port-block', 'std': std, 'lo': lo - 0.4 * mm, 'hi': hi + 0.4 * mm, 'arms': arms})
    for rs in risers:                                        # manifold drops: the square post from a manifold down to its row tube
        c0 = ctr(rs)
        man = next((m for m in mans if abs(ctr(m)[0] - c0[0]) < 2 * mm), None)
        if man is None:
            NOTES.append(f'riser at {r5l(c0)} is under no manifold: left alone')
            continue
        foot = np.array([c0[0], float(rs['lo'][1]) + 3.5 * mm, c0[2]])
        cb = [c for c in cubes if np.all(np.abs(ctr(c) - foot) < 2 * mm)]
        used |= {id(c) for c in cb}
        arms = {nm: (foot + np.array(d) * hb, d, r) for nm, d in dirs.items() for r in [tube_arm(foot, d, cold)] if r}
        joints.append({'kind': 'drop-leg', 'std': [rs] + cb, 'lo': foot - hb, 'hi': foot + hb, 'arms': arms, 'man': man, 'foot': foot, 'riser': rs})
    for cu in cubes:
        if id(cu) in used:
            continue
        c0 = ctr(cu)
        arms = {nm: (c0 + np.array(d) * hb, d, r) for nm, d in dirs.items() for r in [tube_arm(c0, d, cold)] if r}
        if not arms:
            NOTES.append(f'cube joint at {r5l(c0)}: no tube found leaving it; left alone')
            continue
        joints.append({'kind': 'tube-joint', 'std': [cu], 'lo': c0 - hb, 'hi': c0 + hb, 'arms': arms, 'c0': c0})

    def room(j, p0, d):
        """free tube from a body's face at p0 along d to the next body, halved (the other body's nut takes the rest)"""
        d = np.array(d, dtype=float)
        best = 1.0
        for o in joints:
            if o is j:
                continue
            perp = (1.0 - np.abs(d)) > 0.5
            if np.any((p0 < o['lo'] - 1e-4)[perp]) or np.any((p0 > o['hi'] + 1e-4)[perp]):
                continue
            gap = float(np.min(np.where(d > 0, o['lo'] - p0, p0 - o['hi'])[np.abs(d) > 0.5]))
            if gap > -1e-4:
                best = min(best, gap)
        return (best - 0.8 * mm) / 2 if best < 1.0 else 1.0

    counts = {}
    for j in joints:
        std, arms = j['std'], j['arms']
        rooms = {nm: room(j, p0, d) for nm, (p0, d, r) in arms.items()}
        tubes = {nm: {'radius': r5(arms[nm][2]), 'free_tube_for_nut': r5(min(rooms[nm], 0.05))} for nm in arms}
        c0 = (j['lo'] + j['hi']) / 2
        if j['kind'] == 'port-block':
            K.piece('port-block', f'Cold plate port block at x={c0[0] * 1000:+.0f} z={c0[2] * 1000:+.0f} mm', cold,
                    'machined port block on the plate rim with two cap screws; compression nut and ferrule collar round the branch tube',
                    replaces=[T.ref(it) for it in std], encloses=boxes_of(std), may_enter=[grow(j['lo'], j['hi'], 0.011)],
                    measured={'old_block_lo': r5l(j['lo'] + 0.4 * mm), 'old_block_hi': r5l(j['hi'] - 0.4 * mm), 'tubes': tubes}, chosen={'nut_across_flats': 0.01})
            K.box(FIT, j['lo'], j['hi'], 0.8 * mm)
            ext = j['hi'] - j['lo']
            off = np.array([4.6 * mm, 0, 0]) if ext[0] >= ext[2] else np.array([0, 0, 4.6 * mm])
            for sd in (-1, 1):
                K.add(SCREW, screw(SCREW, 2.8 * mm, 0.9 * mm), frame((c0[0] + sd * off[0], j['hi'][1], c0[2] + sd * off[2]), (1, 0, 0), (0, 0, -1)))
        elif j['kind'] == 'drop-leg':
            man, foot, rs = j['man'], j['foot'], j['riser']
            rm, ym = float(man['hi'][1] - man['lo'][1]) / 2, float(ctr(man)[1])
            K.piece('drop-leg', f'Manifold drop at x={c0[0] * 1000:+.0f} z={c0[2] * 1000:+.0f} mm', cold,
                    'drop pipe welded into the manifold, union nut, forged elbow block with a compression nut on the row tube',
                    replaces=[T.ref(it) for it in std], encloses=boxes_of(std), may_enter=[grow(man['lo'], man['hi'], 0.0005), grow(foot - 0.016, foot + 0.016, 0.0)],
                    measured={'manifold_center_y': r5(ym), 'manifold_radius': r5(rm), 'old_post_lo': r5l(rs['lo']), 'old_post_hi': r5l(rs['hi']), 'row_tubes': tubes},
                    chosen={'drop_pipe_radius': 0.00515, 'union_across_flats': 0.0124})
            K.box(FIT, foot - hb, foot + hb, 1.2 * mm)
            Mv = along(foot, (0, 1, 0))
            a0, a1 = hb - 0.3 * mm, ym - rm - foot[1]         # a1: the manifold's underside
            K.add(FIT, lathe([(a0, 5.6 * mm), (a0 + 0.8 * mm, 5.6 * mm), (a0 + 1.4 * mm, 5.15 * mm), (a1 - 1.5 * mm, 5.15 * mm), (a1 - 1.0 * mm, 5.75 * mm), (a1 + rm, 5.75 * mm)], 32), Mv)
            K.add(FIT, hexnut(12.4 * mm, a1 - 9.4 * mm, a1 - 4.4 * mm), Mv)
        else:
            ks = sorted(arms)
            kind = {4: 'cross', 3: 'tee', 1: 'tube end'}.get(len(ks), 'union' if ks in (['+x', '-x'], ['+z', '-z']) else 'elbow')
            counts[kind] = counts.get(kind, 0) + 1
            K.piece('tube-joint', f'Tube {kind} at x={c0[0] * 1000:+.0f} z={c0[2] * 1000:+.0f} mm', cold,
                    f'forged {kind} body with a compression nut and ferrule collar on each tube', replaces=[T.ref(it) for it in std], encloses=boxes_of(std),
                    may_enter=[grow(c0 - 0.016, c0 + 0.016, 0.0)], measured={'old_cube_center': r5l(c0), 'tubes': tubes}, chosen={'body': 0.0088, 'nut_across_flats': 0.01})
            K.box(FIT, j['lo'], j['hi'], 1.2 * mm)
        for nm, (p0, d, r) in arms.items():
            for mat, sol in compression_nut(r, 0.0, rooms[nm]):
                K.add(mat, sol, along(p0, d))
    INFO['cooling'].update({'port_blocks_built': sum(j['kind'] == 'port-block' for j in joints), 'drops_built': sum(j['kind'] == 'drop-leg' for j in joints), 'joints_built': counts})
    # --- manifold ends: a quick-disconnect plug at the rear, a domed cap with a bleed plug at the front
    for man in mans:
        c0 = ctr(man)
        rm = float(man['hi'][1] - man['lo'][1]) / 2
        for sg in (-1.0, 1.0):
            zend = float(man['lo'][2] if sg < 0 else man['hi'][2])
            zlo = np.array([c0[0] - 0.011, c0[1] - 0.011, min(zend - 0.004 * sg, zend + 0.03 * sg)])
            zhi = np.array([c0[0] + 0.011, c0[1] + 0.011, max(zend - 0.004 * sg, zend + 0.03 * sg)])
            old = [it for it in (i_ for k, o in enumerate(T.objs) if o['group'] == cold and not (np.any(o['hi'] < zlo) or np.any(o['lo'] > zhi)) for i_ in T.islands(k))
                   if it is not man and np.all(it['lo'] >= zlo - 1e-6) and np.all(it['hi'] <= zhi + 1e-6)]
            Mz = along((float(c0[0]), float(c0[1]), zend), (0, 0, sg))
            reach = max([0.0] + [float((it['hi'][2] - zend) if sg > 0 else (zend - it['lo'][2])) for it in old])
            if reach > 5 * mm:                               # a collar and a stub: the blind-mate coupling
                ll = [to_local(Mz, it['lo'], it['hi']) for it in old]
                root = [(a, b) for a, b in ll if a[2] < 3 * mm and b[2] - a[2] > 2 * mm]
                r1 = max([rm] + [float(b[0] - a[0]) / 2 for a, b in root])
                a1 = max([4 * mm] + [float(b[2]) for a, b in root])
                a0 = min([0.0] + [float(a[2]) for a, b in root]) - 0.3 * mm
                nose = [(a, b) for a, b in ll if b[2] > a1 + 2 * mm]
                r2 = max([float(b[0] - a[0]) / 2 for a, b in nose]) if nose else r1
                K.piece('qd-plug', f'Liquid quick-disconnect plug, x={c0[0] * 1000:+.0f} mm', cold,
                        'blind-mate coupling: weld bead, hex, grooved body, nose with O-ring, lead-in chamfer and recessed poppet face',
                        replaces=[T.ref(it) for it in old], encloses=boxes_of(old), may_enter=[grow(man['lo'], man['hi'], 0.0005)],
                        measured={'manifold_end': r5l(Mz[:3, 3]), 'manifold_radius': r5(rm), 'old_collar_radius': r5(r1), 'old_collar_from_to': [r5(a0 + 0.3 * mm), r5(a1)], 'old_stub_radius': r5(r2), 'old_stub_end': r5(reach)},
                        chosen={'representative': 'a blind-mate liquid quick disconnect of this size class; no vendor part copied'})
                K.cur['chosen'].update(qd_plug(Mz, rm, a0, a1, r1, reach, r2, 'weld'))
                if 'qd_close' not in VIEWS or c0[0] > 0:
                    view('qd_close', (c0[0] + 0.06, c0[1] + 0.045, zend + sg * 0.11), (c0[0], c0[1], zend + sg * 0.008), 28)
            elif reach < 1 * mm:                             # a bare cut end: a cap
                K.piece('manifold-cap', f'Manifold end cap, x={c0[0] * 1000:+.0f} mm', cold, 'domed weld cap with a hex bleed plug', replaces=[T.ref(it) for it in old],
                        encloses=boxes_of(old), may_enter=[grow(man['lo'], man['hi'], 0.0005)], measured={'manifold_end': r5l(Mz[:3, 3]), 'manifold_radius': r5(rm)}, chosen={'cap_length': 0.0031})
                K.add(FIT, lathe([(-4.2 * mm, rm + 0.3 * mm), (-3.6 * mm, rm + 0.6 * mm), (0.5 * mm, rm + 0.6 * mm), (1.7 * mm, rm - 0.1 * mm), (2.5 * mm, rm - 1.5 * mm), (3.0 * mm, rm - 3.2 * mm), (3.1 * mm, 2.6 * mm)], SEG(2 * rm)), Mz)
                rc = 5.0 * mm / 2 / cos(pi / 6)
                K.add(FIT, lathe([(2.9 * mm, rc, hexf), (4.4 * mm, rc, hexf), (4.7 * mm, rc - 0.3 * mm, hexf), (4.7 * mm, 1.5 * mm, hexf), (3.7 * mm, 1.4 * mm, hexf)], 24), Mz)
                if 'cap_close' not in VIEWS or c0[0] < 0:
                    view('cap_close', (c0[0] + 0.05, c0[1] + 0.04, zend + sg * 0.09), (c0[0], c0[1] - 0.004, zend - sg * 0.004), 28)
    # --- a coupling drawn as a bare cylinder on the end of a hose (GB200/GB300: at the rear corners)
    for cy in T.find(col='nickel', size=(14 * mm, 14 * mm, 20 * mm), tol=0.3 * mm):
        c0 = ctr(cy)
        sg = -1.0 if c0[2] < 0 else 1.0                      # it points out of the tray's nearer end
        zin = float(cy['hi'][2] if sg < 0 else cy['lo'][2])  # the end the hose enters
        r = float(cy['hi'][0] - cy['lo'][0]) / 2
        L = float(cy['hi'][2] - cy['lo'][2])
        hit = T.ray((c0[0], c0[1] + 0.009, zin - sg * 0.006), (0, -1, 0), 0.012)
        rh = 0.009 - hit[1] if hit is not None else None
        hose = hit is not None and 0.0025 < rh < 0.0055
        Mz = along((float(c0[0]), float(c0[1]), zin), (0, 0, sg))
        group = T.objs[cy['obj']]['group']
        K.piece('qd-plug', f'Liquid quick-disconnect plug, x={c0[0] * 1000:+.0f} mm', group,
                'blind-mate coupling: ' + ('crimp ferrule on the hose, ' if hose else '') + 'hex, grooved body, nose with O-ring, lead-in chamfer and recessed poppet face',
                replaces=[T.ref(cy)], encloses=boxes_of([cy]), may_enter=[grow(Mz[:3, 3] - 0.014, Mz[:3, 3] + 0.014, 0.0)],
                measured={'old_cylinder_radius': r5(r), 'old_cylinder_length': r5(L), 'hose_end': r5l(Mz[:3, 3]), 'hose_radius': r5(rh) if hose else None},
                chosen={'collar_share_of_length': 0.4, 'representative': 'a blind-mate liquid quick disconnect of this size class; no vendor part copied'})
        K.cur['chosen'].update(qd_plug(Mz, rh if hose else r - 1.5 * mm, -0.3 * mm, 0.4 * L, r, L, r, 'hose' if hose else 'weld'))
        if 'qd_close' not in VIEWS or c0[0] > 0:
            view('qd_close', (c0[0] + 0.06, c0[1] + 0.05, zin + sg * 0.12), (c0[0], c0[1], zin + sg * 0.012), 28)
    if risers:
        rs = min(risers, key=lambda r_: (ctr(r_)[0], abs(ctr(r_)[2])))
        c0 = ctr(rs)
        view('drop_close', (c0[0] + 0.085, c0[1] + 0.07, c0[2] + 0.075), (c0[0] + 0.004, c0[1], c0[2]), 30)
    if blocks:
        bk = min(blocks, key=lambda b_: (abs(ctr(b_)[0] + 0.11) + abs(ctr(b_)[2] + 0.1)))
        c0 = ctr(bk)
        view('port_close', (c0[0] + 0.06, c0[1] + 0.065, c0[2] + 0.085), (c0[0], c0[1], c0[2] - 0.006), 30)
        view('fittings_wide', (c0[0] + 0.14, c0[1] + 0.17, c0[2] + 0.19), (c0[0], c0[1], c0[2] - 0.02), 32)


for kind_, fn in (('clip', assemble_clip), ('nv', assemble_nv), ('cooling', assemble_cooling)):
    if want(kind_):
        fn()
say('built', len(K.pieces), 'pieces', f'({time.time() - T0:.1f} s)')


# ---------------------------------------------------------------------------------------------------------------------
# checks: touching, clashes, budget
# ---------------------------------------------------------------------------------------------------------------------
def piece_arrays(p):
    Vs, Ts, n = [], [], 0
    for _, V, Tt in p['solids']:
        Vs.append(V)
        Ts.append(Tt + n)
        n += len(V)
    return np.concatenate(Vs), np.concatenate(Ts)


def check_piece(p):
    V, Tt = piece_arrays(p)
    p['lo'], p['hi'], p['triangles'] = V.min(0), V.max(0), int(len(Tt))
    bvh = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(int(i) for i in t) for t in Tt], epsilon=0.0)
    own = set(STATIC) if p['group'] in STATIC else {p['group']}
    allow = [(a - 0.0003, b + 0.0003) for a, b in p['encloses']] + p['may_enter']
    olds = [(np.array(r_['lo']) - 0.001, np.array(r_['hi']) + 0.001) for r_ in p['replaces']]
    p['clashes'], p['touches'] = {}, None
    near = None
    for k, o in enumerate(T.objs):
        if np.any(o['hi'] < p['lo'] - TOUCH) or np.any(o['lo'] > p['hi'] + TOUCH):
            continue
        pairs = bvh.overlap(T.bvh(k))
        if pairs:
            pr = np.array(pairs, dtype=np.int64)
            A, B = V[Tt[pr[:, 0]]], o['V'][o['T'][pr[:, 1]]]
            mlo, mhi = np.maximum(A.min(1), B.min(1)), np.minimum(A.max(1), B.max(1))      # where a pair of triangles can meet
            ok = np.zeros(len(pr), dtype=bool)
            for a, b in allow:
                ok |= np.all(mlo >= a - 0.0003, axis=1) & np.all(mhi <= b + 0.0003, axis=1)
            if o['group'] in own:
                p['touches'] = o['name']
            if (~ok).any():
                clo_, chi_ = mlo[~ok].min(0), mhi[~ok].max(0)
                p['clashes'][o['name']] = {'triangles': int(len(np.unique(pr[~ok, 1]))), 'lo': r5l(clo_), 'hi': r5l(chi_),
                                           'old_part_crossed_it_too': bool(any(np.all(clo_ <= b) and np.all(chi_ >= a) for a, b in olds))}
        elif o['group'] in own and p['touches'] is None:
            tb = T.bvh(k)
            for v in V[::max(1, len(V) // 600)]:
                hit = tb.find_nearest(Vector(v), TOUCH)
                if hit[0] is not None:
                    near = o['name']
                    break
    if p['touches'] is None:
        p['touches'] = near


for p in K.pieces:
    check_piece(p)
by_name = {p['name']: p for p in K.pieces}
for p in K.pieces:
    carrier = p
    seen = set()
    while carrier['touches'] is None and carrier['rides'] and carrier['rides'] not in seen:
        seen.add(carrier['rides'])
        carrier = by_name[carrier['rides']]
    p['carried_by'] = p['touches'] or (f'{carrier["name"]} -> {carrier["touches"]}' if carrier['touches'] else None)
    if p['carried_by'] is None:
        FAIL.append(f'{p["name"]} floats: it touches nothing of its own group ({p["group"]}) and rides on nothing that does')
TOTAL = sum(p['triangles'] for p in K.pieces)
if TOTAL > BUDGET:
    FAIL.append(f'{TOTAL} triangles: over the budget of {BUDGET}')
n_clash = sum(len(p['clashes']) for p in K.pieces)
say('checked:', TOTAL, 'triangles;', n_clash, 'piece/object clashes', f'({time.time() - T0:.1f} s)')
kinds = {}
for p in K.pieces:
    kinds.setdefault(p['kind'], []).append(p)
for kind, ps in kinds.items():
    cl = {}
    for p in ps:
        for o, c in p['clashes'].items():
            cl[o] = cl.get(o, 0) + c['triangles']
    say(f'  {kind}: x{len(ps)}, {sum(p["triangles"] for p in ps)} triangles, group {sorted({p["group"] for p in ps})}', ('clashes ' + json.dumps(cl)) if cl else '')


# ---------------------------------------------------------------------------------------------------------------------
# meshes: one object per material and file, exported in the tray's coordinates
# ---------------------------------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene


def make_material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    base, metal, rough = MATERIALS[name][:3]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(nd for nd in m.node_tree.nodes if nd.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    m.use_backface_culling = True
    return m


def make_object(name, V, Tt):
    me = bpy.data.meshes.new(name)
    Vb = np.stack([V[:, 0], -V[:, 2], V[:, 1]], axis=1)                       # site -> Blender (z up)
    me.vertices.add(len(Vb))
    me.vertices.foreach_set('co', Vb.ravel())
    me.loops.add(len(Tt) * 3)
    me.loops.foreach_set('vertex_index', Tt.ravel())
    me.polygons.add(len(Tt))
    me.polygons.foreach_set('loop_start', np.arange(len(Tt)) * 3)
    me.polygons.foreach_set('loop_total', np.full(len(Tt), 3))
    me.polygons.foreach_set('use_smooth', np.ones(len(Tt), dtype=bool))
    me.update(calc_edges=True)
    me.validate()
    me.set_sharp_from_angle(angle=rad(32))
    nrm = np.cross(Vb[Tt[:, 1]] - Vb[Tt[:, 0]], Vb[Tt[:, 2]] - Vb[Tt[:, 0]])
    ax = np.abs(nrm).argmax(1)
    P = Vb[Tt]                                                                # (m, 3, 3)
    ia, ib = np.array([1, 0, 0])[ax], np.array([2, 2, 1])[ax]
    uv = np.stack([np.take_along_axis(P, ia[:, None, None].repeat(3, 1), 2)[..., 0], np.take_along_axis(P, ib[:, None, None].repeat(3, 1), 2)[..., 0]], axis=2) * 10.0
    layer = me.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', uv.reshape(-1))
    me.materials.append(make_material(name))
    o = bpy.data.objects.new(name, me)
    SC.collection.objects.link(o)
    wn = o.modifiers.new('hd_wn', 'WEIGHTED_NORMAL')
    wn.keep_sharp = True
    wn.weight = 50
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=wn.name)
    o.select_set(False)
    return o


FILES = {}                                                   # file key (front, cold, static, ...) -> {material: (V, T)}
for p in K.pieces:
    f = FILES.setdefault(FILE_OF(p['group']), {})
    for mat, V, Tt in p['solids']:
        f.setdefault(mat, []).append((V, Tt))
KIT_OBJS, GLB, STATS = {}, {}, {}
OUT.mkdir(parents=True, exist_ok=True)
for key, mats in FILES.items():
    KIT_OBJS[key] = []
    STATS[key] = {}
    for mat in sorted(mats):
        Vs, Ts, n = [], [], 0
        for V, Tt in mats[mat]:
            Vs.append(V)
            Ts.append(Tt + n)
            n += len(V)
        V, Tt = np.concatenate(Vs), np.concatenate(Ts)
        KIT_OBJS[key].append(make_object(mat, V, Tt))
        STATS[key][mat] = {'triangles': int(len(Tt)), 'lo': r5l(V.min(0)), 'hi': r5l(V.max(0))}
    GLB[key] = OUT / f'tray-parts-{key}-{ACCEL}.glb'
    bpy.ops.object.select_all(action='DESELECT')
    for o in KIT_OBJS[key]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(GLB[key]), export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_materials='EXPORT', export_extras=False)
    bpy.ops.object.select_all(action='DESELECT')
    for o in KIT_OBJS[key]:                                  # another file's objects carry the same material names
        o.name = f'{key} | {o.name}'
        o.data.name = o.name
    # the frame, proved on the written file: its numbers are the builder's (site metres), mesh by mesh
    worst = 0.0
    back = read_glb(GLB[key])
    for b in back:
        st = STATS[key].get(b['mat'])
        if st is None or b['name'] != b['mat']:
            FAIL.append(f'{GLB[key].name}: mesh {b["name"]} / material {b["mat"]} is not one mesh named as its material')
            continue
        worst = max(worst, float(np.abs(b['V'].min(0) - np.array(st['lo'])).max()), float(np.abs(b['V'].max(0) - np.array(st['hi'])).max()))
    if len(back) != len(STATS[key]) or worst > 2e-5:
        FAIL.append(f'{GLB[key].name}: the written file does not hold the built numbers (worst {worst * 1000:.4f} mm, {len(back)} meshes for {len(STATS[key])} materials)')
    STATS[key] = {'file': GLB[key].name, 'take_apart_groups': sorted({p['group'] for p in K.pieces if FILE_OF(p['group']) == key}),
                  'move_m': list(MOVES.get(next(p['group'] for p in K.pieces if FILE_OF(p['group']) == key), (0, 0, 0))),
                  'triangles': sum(v['triangles'] for v in STATS[key].values()), 'frame_check_worst_mm': round(worst * 1000, 5), 'meshes': STATS[key]}
    say('wrote', GLB[key].name, STATS[key]['triangles'], 'triangles,', len(STATS[key]['meshes']), 'meshes; frame check', STATS[key]['frame_check_worst_mm'], 'mm')


# ---------------------------------------------------------------------------------------------------------------------
# kit-<accel>.json
# ---------------------------------------------------------------------------------------------------------------------
def stand_ins(p):
    """a piece's stand-ins by object of the grouped file: how many connected pieces, their triangles, the box round them"""
    out = {}
    for r in p['replaces']:
        e = out.setdefault(r['explode_object'], {'mesh': r['tray_mesh'], 'material': r['material'], 'group': r['group'], 'in_grouped_copy': r['explode_object'], 'whole_mesh': False,
                                                'replaced_by': p['name'], 'connected_pieces': 0, 'triangles': 0, 'bounds_m': {'lo': list(r['lo']), 'hi': list(r['hi'])}})
        e['connected_pieces'] += 1
        e['triangles'] += r['triangles']
        e['bounds_m'] = {'lo': [min(a, b) for a, b in zip(e['bounds_m']['lo'], r['lo'])], 'hi': [max(a, b) for a, b in zip(e['bounds_m']['hi'], r['hi'])]}
    return list(out.values())


def piece_json(p):
    tri = {}
    for mat, V, Tt in p['solids']:
        tri[mat] = tri.get(mat, 0) + int(len(Tt))
    return {'name': p['name'], 'kind': p['kind'], 'what': p['what'], 'group': p['group'], 'file': f'tray-parts-{FILE_OF(p["group"])}-{ACCEL}.glb',
            'bounds_m': {'lo': r5l(p['lo']), 'hi': r5l(p['hi'])}, 'triangles': p['triangles'], 'triangles_by_material': tri,
            'replaces': stand_ins(p), 'carried_by': p['carried_by'], 'clashes': p['clashes'], 'inherited': p['inherited'], 'measured': p['measured'], 'chosen': p['chosen']}


LABELS = []
if SIDECAR.exists():                                         # printed labels the level places as instances over the old noses: easy to hide by name
    LABELS = [{'template': i_.get('template'), 'source': i_.get('source'), 'count': i_.get('count'), 'why': 'printed on the old module noses; the new noses stand over them'}
              for i_ in json.loads(SIDECAR.read_text(encoding='utf-8')).get('instances', []) if 'lid label' in str(i_.get('source', '')).lower() and any(p['kind'] == 'osfp-module' for p in K.pieces)]
PJ = [piece_json(p) for p in K.pieces]
USED = sorted({m for f in STATS.values() for m in f['meshes']})
KIT = {'kit': 'tray-parts', 'accel': ACCEL, 'written': time.strftime('%m/%d/%Y'), 'by': 'Tools/blender_hd/tray_parts_kit_hd.py',
       'frame': 'site metres as in compute-tray-%s-hd.glb (x right, y up, z to the front); the GLBs are +Y up and hold these numbers: every mesh is one instance at the tray root, no offset' % ACCEL,
       'tray': {'explode': EXPLODE_GLB.name, 'triangles': T.tris, 'hd': HD_GLB.name, 'hd_triangles': HD_TRIS, 'moves_m': MOVES, 'static_groups': STATIC},
       'files': [{'file': f['file'], 'group': key, 'take_apart_groups': f['take_apart_groups'], 'moves_with': None if key == 'static' else f'Explode_{f["take_apart_groups"][0]}',
                  'apart_move_m': f['move_m'], 'meshes': {m: v['triangles'] for m, v in f['meshes'].items()}, 'mesh_bounds_m': {m: {'lo': v['lo'], 'hi': v['hi']} for m, v in f['meshes'].items()},
                  'triangles': f['triangles'], 'frame_check_worst_mm': f['frame_check_worst_mm']} for key, f in STATS.items()],
       'triangles': TOTAL, 'triangle_budget': BUDGET,
       'looks': {n: {'base_color_linear': list(MATERIALS[n][0]), 'metallic': MATERIALS[n][1], 'roughness': MATERIALS[n][2], 'finish': MATERIALS[n][3], 'what': MATERIALS[n][4]} for n in USED},
       'hide': [h for pj in PJ for h in pj['replaces']],
       'hide_note': 'No stand-in is a whole mesh: the tray model joins its meshes per material, so each entry is "the triangles of this mesh inside bounds_m" (whole_mesh false). '
                    'The kit does not need them hidden: every piece encloses its stand-in or stands over it. The entries are there for a later step that cuts them out.',
       'hide_instances': LABELS,
       'found': INFO, 'kinds': {k: {'count': len(ps), 'triangles': sum(p['triangles'] for p in ps), 'groups': sorted({p['group'] for p in ps}),
                                    'files': sorted({f'tray-parts-{FILE_OF(p["group"])}-{ACCEL}.glb' for p in ps})} for k, ps in kinds.items()},
       'pieces': PJ,
       'measured_vs_chosen': 'each piece lists under "measured" what was read from the tray model at run time and under "chosen" its own design sizes',
       'frame_proof': {'how': 'each GLB is read back from its own bytes and its mesh bounds compared with the built numbers; every piece is tested against the tray for touching and crossing',
                       'worst_file_difference_mm': max([f['frame_check_worst_mm'] for f in STATS.values()] + [0.0]),
                       'pieces_touching_their_own_group': sum(1 for p in K.pieces if p['touches']), 'pieces_riding_on_a_kit_piece': sum(1 for p in K.pieces if not p['touches'] and p['carried_by']),
                       'pieces_floating': sum(1 for p in K.pieces if not p['carried_by']), 'pieces_with_clashes': sum(1 for p in K.pieces if p['clashes'])},
       'placement': {'static': 'pieces of the group(s) that never move: place at the tray root',
                     'moving': 'a file named for a take-apart group rides with that group (attach to its Explode_<group> root, as the rack feed inlets are: IF.Rider)',
                     'nanite': 'off suggested: thin sheet (0.12 to 0.35 mm), 1.5 mm vents and small turned parts seen from 10 cm',
                     'sides': 'all solids are closed and single-sided'},
       'notes': NOTES, 'failures': FAIL}
(OUT / f'kit-{ACCEL}.json').write_text(json.dumps(KIT, indent=1), encoding='utf-8')
say('wrote', f'kit-{ACCEL}.json')


# ---------------------------------------------------------------------------------------------------------------------
# previews: the kit with the tray, and the tray alone, from the same cameras
# ---------------------------------------------------------------------------------------------------------------------
def previews():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(EXPLODE_GLB))
    tray = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in tray:
        o['grp'] = o.name.split('|')[0].replace('EXPLODE', '').strip()
        o['home'] = tuple(o.location)
        for m in o.data.materials:
            if m:
                m.use_backface_culling = False
    kit = [(key, o) for key, objs in KIT_OBJS.items() for o in objs]
    key_move = {key: MOVES.get(next(p['group'] for p in K.pieces if FILE_OF(p['group']) == key), (0, 0, 0)) for key in KIT_OBJS}

    def pose(apart):
        for o in tray:
            mv = MOVES.get(o['grp'], (0, 0, 0)) if apart else (0, 0, 0)
            h = o['home']
            o.location = (h[0] + mv[0], h[1] - mv[2], h[2] + mv[1])
        for key, o in kit:
            mv = key_move[key] if apart else (0, 0, 0)
            o.location = (mv[0], -mv[2], mv[1])

    SC.render.engine = 'CYCLES'
    SC.cycles.samples = SAMPLES
    SC.cycles.use_denoising = True
    if DEVICE == 'gpu':
        try:
            prefs = bpy.context.preferences.addons['cycles'].preferences
            for kind in ('OPTIX', 'CUDA'):
                prefs.compute_device_type = kind
                prefs.get_devices()
                if any(dv.type == kind for dv in prefs.devices):
                    for dv in prefs.devices:
                        dv.use = dv.type == kind
                    SC.cycles.device = 'GPU'
                    break
        except Exception as e:
            say('preview: gpu not used:', e)
    SC.render.resolution_x, SC.render.resolution_y = WIDTH, WIDTH * 9 // 16
    SC.render.resolution_percentage = 100
    SC.render.image_settings.file_format = 'PNG'
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.50, 0.53, 0.58, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.10
    SC.world = world
    SC.view_settings.view_transform = 'AgX'
    b = lambda q: Vector((q[0], -q[2], q[1]))

    def light(loc, tgt, energy, size):
        L = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
        L.data.energy, L.data.size = energy, size
        L.location = b(loc)
        L.rotation_euler = (b(tgt) - b(loc)).to_track_quat('-Z', 'Y').to_euler()
        SC.collection.objects.link(L)
        return L
    light((0.5, 1.1, 0.9), (0, 0, 0), 16.0, 0.9)
    light((-0.7, 0.9, -0.6), (0, 0, 0), 10.0, 1.2)
    light((0.6, 0.7, -1.0), (0, 0, -0.2), 12.0, 1.0)
    light((-0.5, 0.5, 1.0), (0, 0, 0.3), 8.0, 1.0)
    fill = light((0, 0, 0), (0, 0, 1), 1.0, 0.12)
    floor = bpy.data.meshes.new('floor')
    floor.from_pydata([(-3, -3, -0.0006), (3, -3, -0.0006), (3, 3, -0.0006), (-3, 3, -0.0006)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new('floor', floor)
    fm = bpy.data.materials.new('floor')
    fm.use_nodes = True
    nd = next(n for n in fm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    nd.inputs['Base Color'].default_value = (0.03, 0.032, 0.036, 1)
    nd.inputs['Roughness'].default_value = 0.55
    floor.materials.append(fm)
    SC.collection.objects.link(fo)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    SC.collection.objects.link(cam)
    SC.camera = cam
    cam.data.clip_start, cam.data.clip_end = 0.005, 20.0
    cam.data.sensor_fit = 'VERTICAL'
    shots = dict(VIEWS)
    if SIDECAR.exists():
        hs = json.loads(SIDECAR.read_text(encoding='utf-8')).get('hotspots', {})
        for layer in hs.values():
            for pid, h in layer.items():
                if h.get('view') and f'app_{pid}' not in shots:
                    shots[f'app_{pid}'] = dict(loc=h['view']['pos'], tgt=h['view']['target'], fov=35.0, app=True)
    asked = OPTS.get('views')
    names = [n for n in shots if (n in asked.split(',') if asked else (not shots[n].get('app') or n in APP_VIEWS))]
    PREVIEW.mkdir(parents=True, exist_ok=True)
    for name in names:
        sh = shots[name]
        pose(sh.get('apart', False))
        mv = Vector(MOVES.get(sh.get('follow'), (0, 0, 0))) if sh.get('apart') else Vector((0, 0, 0))
        sh = dict(sh, loc=[a + c for a, c in zip(sh['loc'], mv)], tgt=[a + c for a, c in zip(sh['tgt'], mv)])
        cam.location = b(sh['loc'])
        cam.rotation_euler = (b(sh['tgt']) - b(sh['loc'])).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle_y = rad(sh['fov'])
        dist = (b(sh['tgt']) - b(sh['loc'])).length
        fill.hide_render = dist > 0.25
        fill.data.energy = 0.07 * (dist / 0.12) ** 2
        fill.location = b((sh['loc'][0], sh['loc'][1] + 0.03, sh['loc'][2]))
        fill.rotation_euler = (b(sh['tgt']) - fill.location).to_track_quat('-Z', 'Y').to_euler()
        for which in (['before'] if BEFORE else []) + ['after']:
            for _, o in kit:
                o.hide_render = which == 'before'
            SC.render.filepath = str(PREVIEW / f'{ACCEL}_{name}_{which}.png')
            bpy.ops.render.render(write_still=True)
            say('preview', SC.render.filepath)


APP_VIEWS = ('app_osfp', 'app_clip', 'app_nvconn', 'app_manifold', 'app_qd', 'app_coldplates', 'app_nic')
if PREVIEW and OPTS.get('views') != 'none':
    previews()
for n in NOTES:
    say('note:', n)
if FAIL:
    for f in FAIL:
        print('TRAY_PARTS_FAIL', f)
    if CHECK:
        raise SystemExit(1)
print('TRAY_PARTS_DONE', ACCEL, TOTAL, 'triangles', f'{time.time() - T0:.0f} s')
