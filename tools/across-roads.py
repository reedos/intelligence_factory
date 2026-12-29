"""OpenStreetMap road lights atlas for the Scale across night ground (website).

Builds a 3x2 WebP texture atlas covering all eight campuses on the US map (each cell is a regional square
around its campus corridor):
  0  ohio       Ohio / Indiana / Kentucky / West Virginia (This campus, Meta Prometheus, Cincinnati, Dayton, Columbus, Indianapolis, Louisville)
  1  midwest    Wisconsin / Illinois / NW Indiana (Fairwater Wisconsin, Project Rainier, Chicago, Milwaukee)
  2  atlanta    Georgia (Fairwater Atlanta, Atlanta metro)
  3  memphis    Tennessee / Mississippi / Arkansas (SpaceXAI Colossus 1 & 2, Memphis metro)
  4  louisiana  Louisiana / Mississippi / Arkansas (Meta Hyperion, Monroe, Shreveport)
  5  texas      Texas (Stargate Abilene, Dallas-Fort Worth)

Each cell paints real OpenStreetMap roads (highway=motorway..service, ODbL, "(c) OpenStreetMap contributors")
weighted by NASA VIIRS night brightness (T_Across_Emit R), matching if_unreal_59 Tools/geo/build_roadlights.py:
  R  road lights (square-root energy domain, matching ground-emit.webp)
  G  feathered state & tile coverage mask (0 outside covered states or near tile borders)
  B  0

Writes:
  public/textures/across/roads.webp    (3840 x 2560, 1280 px per cell, desktop)
  public/textures/across/roads-s.webp  (1920 x 1280,  640 px per cell, mobile)
Updates src/scenes/across-ground.json with the `roads` atlas metadata and OpenStreetMap attribution.

Downloads each needed Geofabrik state PBF one at a time into a temporary folder (reusing any state already
cached in if_unreal_59/SourceArt/geo/raw/osm/) and removes temporary PBFs as soon as their tiles are painted,
so disk usage stays low.

  python -I tools/across-roads.py [--keep-pbf]
"""
import json, os, shutil, subprocess, sys, tempfile, time
import site
sys.path.append(site.getusersitepackages())
from pathlib import Path
import numpy as np
import cv2
import osmium
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
sys.path.insert(0, 'C:/Users/reedo/projects/if_unreal_59/Tools/geo')
import geo_common as G

t0 = time.time()
say = lambda *a: print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'public' / 'textures' / 'across'
META_PATH = ROOT / 'src' / 'scenes' / 'across-ground.json'
CACHE_OSM = G.RAW / 'osm'
KEEP_PBF = '--keep-pbf' in sys.argv

COLS, ROWS = 3, 2
CELL_PX = 1280       # desktop cell size -> 3840 x 2560 atlas
MOBILE_PX = 640      # mobile cell size  -> 1920 x 1280 atlas
RASTER_PX = 2560     # supersampled raster per cell before Lanczos downscale

FIPS = {
    'ohio': '39', 'indiana': '18', 'kentucky': '21', 'west-virginia': '54',
    'wisconsin': '55', 'illinois': '17', 'georgia': '13',
    'tennessee': '47', 'mississippi': '28', 'arkansas': '05',
    'louisiana': '22', 'texas': '48',
}

# 6 regional tiles covering every campus on the US map (site km: x east, z south)
TILES = [
    {'id': 'ohio',      'cx':  640.0, 'cz': -350.0, 'side': 440.0, 'states': ['ohio', 'indiana', 'kentucky', 'west-virginia'], 'from_existing': True},
    {'id': 'midwest',   'cx':  340.0, 'cz': -610.0, 'side': 360.0, 'states': ['wisconsin', 'illinois', 'indiana']},
    {'id': 'atlanta',   'cx':  709.0, 'cz':  341.0, 'side': 340.0, 'states': ['georgia']},
    {'id': 'memphis',   'cx':  185.0, 'cz':  213.0, 'side': 340.0, 'states': ['tennessee', 'mississippi', 'arkansas']},
    {'id': 'louisiana', 'cx':   45.0, 'cz':  506.0, 'side': 340.0, 'states': ['louisiana', 'mississippi', 'arkansas']},
    {'id': 'texas',     'cx': -620.0, 'cz':  480.0, 'side': 440.0, 'states': ['texas']},
]

# Road class weights & line widths at RASTER_PX (~133-172 m/px)
CLASSES = {
    'motorway': (1.0, 3), 'trunk': (0.9, 2), 'primary': (0.8, 2), 'secondary': (0.65, 2), 'tertiary': (0.5, 1),
    'motorway_link': (0.75, 1), 'trunk_link': (0.65, 1), 'primary_link': (0.6, 1), 'secondary_link': (0.5, 1),
    'tertiary_link': (0.45, 1), 'residential': (0.38, 1), 'unclassified': (0.3, 1), 'living_street': (0.3, 1),
    'service': (0.14, 1),
}

# Load NASA VIIRS night brightness & US state polygons once
build = json.loads((G.OUT / 'build.json').read_text(encoding='utf-8'))
INNER = build['inner']
emit_raw = cv2.imread(str(G.OUT / 'T_Across_Emit.png'), cv2.IMREAD_UNCHANGED)
VIIRS = (emit_raw[:, :, 2] if emit_raw.ndim == 3 else emit_raw).astype(np.float32) / 255.0
del emit_raw
VH, VW = VIIRS.shape
STATES_POLY = G.lower48()
say('loaded VIIRS', VIIRS.shape, 'and state polygons')


def rect_of(t):
    h = t['side'] / 2.0
    return (t['cx'] - h, t['cx'] + h, t['cz'] - h, t['cz'] + h)


def lonlat_bounds(rect):
    xs = np.linspace(rect[0], rect[1], 32)
    zs = np.linspace(rect[2], rect[3], 32)
    X, Z = np.meshgrid(xs, zs)
    lon, lat = G.world_inv(X.ravel(), Z.ravel())
    return float(lon.min() - 0.05), float(lon.max() + 0.05), float(lat.min() - 0.05), float(lat.max() + 0.05)


def to_px(lon, lat, rect, px):
    x, z = G.world(lon, lat)
    u = (x - rect[0]) / (rect[1] - rect[0]) * px
    v = (z - rect[2]) / (rect[3] - rect[2]) * px
    return np.round(np.stack([u, v], 1) * 16).astype(np.int32)


def sample_viirs(rect, px):
    km_px = (rect[1] - rect[0]) / px
    xs = (rect[0] + (np.arange(px) + 0.5) * km_px - INNER[0]) / (INNER[1] - INNER[0]) * VW - 0.5
    zs = (rect[2] + (np.arange(px) + 0.5) * km_px - INNER[2]) / (INNER[3] - INNER[2]) * VH - 0.5
    mx, mz = np.meshgrid(xs.astype(np.float32), zs.astype(np.float32))
    return np.clip(cv2.remap(VIIRS, mx, mz, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT), 0.0, 1.0)


def state_coverage(rect, states, px):
    cov = np.zeros((px, px), np.uint8)
    for st in states:
        for poly in STATES_POLY.get(FIPS[st], []):
            cv2.fillPoly(cov, [to_px(np.array(r)[:, 0], np.array(r)[:, 1], rect, px) for r in poly if len(r) >= 3], 255, cv2.LINE_AA, shift=4)
    f = int(px * 0.09)
    ramp = np.clip(np.minimum(np.arange(px), px - 1 - np.arange(px)) / max(1, f), 0.0, 1.0).astype(np.float32)
    ramp = ramp * ramp * (3.0 - 2.0 * ramp)
    edge = np.minimum(ramp[None, :], ramp[:, None])
    return np.clip(cv2.GaussianBlur(cov.astype(np.float32) / 255.0, (0, 0), px * 0.004) * edge, 0.0, 1.0)


def bake_from_existing(t):
    """Crop and resample Tile 0 cleanly from the already-built 8192x8192 T_Across_Roads.png."""
    src_meta = json.loads((G.OUT / 'roads.json').read_text(encoding='utf-8'))
    sr = src_meta['rect_km']
    src_img = np.asarray(Image.open(G.OUT / 'T_Across_Roads.png'))   # RGB: R=lights, G=cov
    SH, SW = src_img.shape[:2]
    rect = rect_of(t)
    km_px = (rect[1] - rect[0]) / CELL_PX
    xs = (rect[0] + (np.arange(CELL_PX) + 0.5) * km_px - sr[0]) / (sr[1] - sr[0]) * SW - 0.5
    zs = (rect[2] + (np.arange(CELL_PX) + 0.5) * km_px - sr[2]) / (sr[3] - sr[2]) * SH - 0.5
    mx, mz = np.meshgrid(xs.astype(np.float32), zs.astype(np.float32))
    # Remap in linear energy for R to preserve brightness across downscale
    r_lin = (src_img[:, :, 0].astype(np.float32) / 255.0) ** 2
    g_src = src_img[:, :, 1].astype(np.float32) / 255.0
    # Prefilter for clean 2x-4x downscale
    r_lin = cv2.GaussianBlur(r_lin, (0, 0), 1.4)
    r_out = np.sqrt(np.clip(cv2.remap(r_lin, mx, mz, cv2.INTER_AREA, borderMode=cv2.BORDER_CONSTANT), 0.0, 1.0))
    g_out = np.clip(cv2.remap(g_src, mx, mz, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT), 0.0, 1.0)
    # Smooth border feather inside the tile so edges never show
    f = int(CELL_PX * 0.09)
    ramp = np.clip(np.minimum(np.arange(CELL_PX), CELL_PX - 1 - np.arange(CELL_PX)) / max(1, f), 0.0, 1.0).astype(np.float32)
    ramp = ramp * ramp * (3.0 - 2.0 * ramp)
    g_out *= np.minimum(ramp[None, :], ramp[:, None])
    out = np.zeros((CELL_PX, CELL_PX, 3), np.uint8)
    out[:, :, 0] = (r_out * 255.0 + 0.5).astype(np.uint8)
    out[:, :, 1] = (g_out * 255.0 + 0.5).astype(np.uint8)
    say(f"tile {t['id']}: resampled from existing T_Across_Roads.png (mean R={r_out.mean():.4f}, cov={g_out.mean():.3f})")
    return out


# Accumulate raster buffers per dynamic tile, streaming one state PBF at a time to minimize disk footprint
dyn_tiles = [t for t in TILES if not t.get('from_existing')]
bufs = {}
for t in dyn_tiles:
    r = rect_of(t)
    bufs[t['id']] = {
        'tile': t, 'rect': r, 'll': lonlat_bounds(r),
        'roads': np.zeros((RASTER_PX, RASTER_PX), np.uint8),
        'motor': np.zeros((RASTER_PX, RASTER_PX), np.uint8),
        'ways': 0,
    }

needed_states = []
for t in dyn_tiles:
    for st in t['states']:
        if st not in needed_states:
            needed_states.append(st)

tmp_dir = Path(tempfile.mkdtemp(prefix='osm_roads_'))
try:
    for st in needed_states:
        cached = CACHE_OSM / f'{st}-latest.osm.pbf'
        if cached.exists():
            pbf = cached
            temp_file = None
            say(f'state {st}: using cached {pbf.name}')
        else:
            url = f'https://download.geofabrik.de/north-america/us/{st}-latest.osm.pbf'
            pbf = tmp_dir / f'{st}-latest.osm.pbf'
            temp_file = pbf
            say(f'state {st}: downloading {url} ...')
            subprocess.run(['curl.exe', '-4', '-fL', '--silent', '--show-error', '-o', str(pbf), url], check=True)
            say(f'state {st}: downloaded {pbf.stat().st_size / 1e6:.1f} MB')

        targets = [bufs[t['id']] for t in dyn_tiles if st in t['states']]
        batches = {b['tile']['id']: {c: [] for c in CLASSES} for b in targets}
        union_lon0 = min(b['ll'][0] for b in targets)
        union_lon1 = max(b['ll'][1] for b in targets)
        union_lat0 = min(b['ll'][2] for b in targets)
        union_lat1 = max(b['ll'][3] for b in targets)

        def flush(b, c):
            bl = batches[b['tile']['id']][c]
            if not bl:
                return
            w, th = CLASSES[c]
            pts_list = [to_px(a[:, 0], a[:, 1], b['rect'], RASTER_PX) for a in bl]
            tmp = np.zeros((RASTER_PX, RASTER_PX), np.uint8)
            cv2.polylines(tmp, pts_list, False, int(w * 255), th, cv2.LINE_AA, shift=4)
            np.maximum(b['roads'], tmp, out=b['roads'])
            if c in ('motorway', 'trunk'):
                np.maximum(b['motor'], tmp, out=b['motor'])
            b['ways'] += len(bl)
            bl.clear()

        fp = osmium.FileProcessor(str(pbf)).with_locations().with_filter(osmium.filter.KeyFilter('highway'))
        for o in fp:
            if not o.is_way():
                continue
            c = o.tags.get('highway')
            if c not in CLASSES:
                continue
            try:
                pts = [(nd.lon, nd.lat) for nd in o.nodes]
            except osmium.InvalidLocationError:
                continue
            if len(pts) < 2:
                continue
            a = np.asarray(pts, np.float64)
            lon_min, lon_max = a[:, 0].min(), a[:, 0].max()
            lat_min, lat_max = a[:, 1].min(), a[:, 1].max()
            if lon_max < union_lon0 or lon_min > union_lon1 or lat_max < union_lat0 or lat_min > union_lat1:
                continue
            for b in targets:
                l0, l1, a0, a1 = b['ll']
                if lon_max < l0 or lon_min > l1 or lat_max < a0 or lat_min > a1:
                    continue
                bl = batches[b['tile']['id']][c]
                bl.append(a)
                if len(bl) >= 20000:
                    flush(b, c)
        for b in targets:
            for c in CLASSES:
                flush(b, c)
        say(f"state {st}: rasterized into {[b['tile']['id'] for b in targets]}")
        if temp_file and temp_file.exists() and not KEEP_PBF:
            temp_file.unlink()
            say(f'state {st}: removed temp PBF')
finally:
    if not KEEP_PBF:
        shutil.rmtree(tmp_dir, ignore_errors=True)

# Compose the 3x2 atlas (RGB: R=road lights, G=coverage mask, B=0)
atlas = np.zeros((ROWS * CELL_PX, COLS * CELL_PX, 3), np.uint8)
meta_tiles = []
for idx, t in enumerate(TILES):
    col, row = idx % COLS, idx // COLS
    rect = rect_of(t)
    if t.get('from_existing'):
        cell = bake_from_existing(t)
    else:
        b = bufs[t['id']]
        roads = b['roads'].astype(np.float32) / 255.0
        motor = b['motor'].astype(np.float32) / 255.0
        V = sample_viirs(rect, RASTER_PX)
        cov = state_coverage(rect, t['states'], RASTER_PX)
        detail = cv2.GaussianBlur(roads, (0, 0), 0.7)
        dens = cv2.GaussianBlur(roads, (0, 0), 5.0)
        L = V * (0.22 + 0.78 * detail / np.maximum(dens, 0.3))
        L = np.maximum(L, 0.07 * cv2.GaussianBlur(motor, (0, 0), 0.8))
        L = np.clip(L, 0.0, 1.0)
        # Downscale in linear energy for crisp anti-aliased streets at CELL_PX
        L_lin = cv2.resize(L * L, (CELL_PX, CELL_PX), interpolation=cv2.INTER_AREA)
        L_out = np.sqrt(np.clip(L_lin, 0.0, 1.0))
        cov_out = cv2.resize(cov, (CELL_PX, CELL_PX), interpolation=cv2.INTER_AREA)
        cell = np.zeros((CELL_PX, CELL_PX, 3), np.uint8)
        cell[:, :, 0] = (L_out * 255.0 + 0.5).astype(np.uint8)
        cell[:, :, 1] = (cov_out * 255.0 + 0.5).astype(np.uint8)
        say(f"tile {t['id']}: {b['ways']} ways, mean R={L_out.mean():.4f}, cov={cov_out.mean():.3f}")
    atlas[row * CELL_PX:(row + 1) * CELL_PX, col * CELL_PX:(col + 1) * CELL_PX] = cell
    meta_tiles.append({
        'id': t['id'],
        'col': col, 'row': row,
        'rect': [round(v, 2) for v in rect],
        'states': t['states'],
    })

OUT_DIR.mkdir(parents=True, exist_ok=True)
p_hi = OUT_DIR / 'roads.webp'
Image.fromarray(atlas).save(p_hi, 'WEBP', quality=86, method=6)
say(f'wrote {p_hi.name}: {atlas.shape[1]}x{atlas.shape[0]}, {p_hi.stat().st_size / 1024:.0f} KB')

atlas_s = cv2.resize(atlas, (COLS * MOBILE_PX, ROWS * MOBILE_PX), interpolation=cv2.INTER_AREA)
p_lo = OUT_DIR / 'roads-s.webp'
Image.fromarray(atlas_s).save(p_lo, 'WEBP', quality=84, method=6)
say(f'wrote {p_lo.name}: {atlas_s.shape[1]}x{atlas_s.shape[0]}, {p_lo.stat().st_size / 1024:.0f} KB')

meta = json.loads(META_PATH.read_text(encoding='utf-8'))
meta['roads'] = {
    'cols': COLS, 'rows': ROWS,
    'tiles': meta_tiles,
    'source': 'OpenStreetMap contributors via Geofabrik (ODbL)',
}
if 'OpenStreetMap' not in meta.get('sources', ''):
    meta['sources'] = meta['sources'].rstrip('; ') + '; OpenStreetMap contributors (ODbL)'
meta['built'] = time.strftime('%m/%d/%Y')
META_PATH.write_text(json.dumps(meta, indent=1) + '\n', encoding='utf-8', newline='\n')
say('updated', META_PATH)
