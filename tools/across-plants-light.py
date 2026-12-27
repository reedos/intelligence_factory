"""The baked light of the map's power plants, from the raw picture Blender leaves (.npy, sRGB bytes) to the files used:
public/textures/across/plants.webp (2048) and plants-s.webp (1024, phones), or one PNG for Unreal. Called by
tools/blender/build-across-assets.py.   python -I tools/across-plants-light.py <target.webp|png>"""
import sys, site
sys.path.append(site.getusersitepackages())
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(sys.argv[1]); raw = out.with_suffix('.npy'); im = Image.fromarray(np.load(raw))
if out.suffix == '.png': im.save(out)
else:
    im.save(out, 'WEBP', quality=88, method=6)
    im.resize((1024, 1024), Image.BOX).save(out.with_name(out.stem + '-s.webp'), 'WEBP', quality=84, method=6)
raw.unlink()
for p in [out, out.with_name(out.stem + '-s.webp')]:
    if p.exists(): print(p.name, p.stat().st_size // 1024, 'KB')
