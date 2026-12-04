# Does the seated cooling layer pass through anything? Run on a tray .blend that build-compute.py saved:
#   blender --background --factory-startup tools/blender/compute-tray-gb200.blend --python tools/blender/check-cooling-seat.py
# The cooling layer's parts carry the custom property ifxLayer = 'cooling' (build-compute.py LAYER; tray.js 'Cooling layer').
# Every triangle of the layer is tested against every triangle of the rest of the tray (two BVH trees, overlap): a pair
# that intersects is a part of the layer standing in a board part, a cable or the chassis. Printed per part of the rest,
# in tray units (10 cm; x right, y up, z to the front), with where the layer meets it; COOLING_SEAT_CLASHES <n> ends the
# report. Expected and listed apart: the hose ends in the manifold block's ports (they are pushed into it) and, on Vera Rubin,
# the rails' rear ends in the tray's blind-mate couplings.
# Also printed: under each cold plate, the gap from its copper face down to the tallest part below it (the thermal
# interface, nvl-tray-layout.js NVL_PLATE_TIM: 0.004).
import bpy, bmesh, json, sys
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

LAY=json.loads((Path(bpy.data.filepath).resolve().parent/'references'/'rack-tray-layout.json').read_text())
deps=bpy.context.evaluated_depsgraph_get()
def tris(objs):
    verts=[];faces=[];owner=[]
    for o in objs:
        e=o.evaluated_get(deps);me=e.to_mesh();me.calc_loop_triangles();mw=o.matrix_world;base=len(verts)
        verts+=[mw@v.co for v in me.vertices]
        for t in me.loop_triangles:
            faces.append(tuple(base+i for i in t.vertices));owner.append((o.name,me.materials[t.material_index].name if me.materials else ''))
        e.to_mesh_clear()
    return verts,faces,owner
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
# -- <text> after the script tests the parts whose name or material contains <text> instead (e.g. -- "MCIO twinax" for
# the drive cables that were re-routed under the seated hoses), against everything else
PART=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else None
is_part=(lambda o:PART in o.name or any(m and PART in m.name for m in o.data.materials)) if PART else (lambda o:o.get('ifxLayer')=='cooling')
cool=[o for o in meshes if is_part(o)];rest=[o for o in meshes if not is_part(o)]
cv,cf,co=tris(cool);rv,rf,ro=tris(rest)
site=lambda p:(round(p.x*10,3),round(p.z*10,3),round(-p.y*10,3))
pairs=BVHTree.FromPolygons(cv,cf).overlap(BVHTree.FromPolygons(rv,rf))
stem=Path(bpy.data.filepath).stem
M=LAY['nvl'].get('manifold') if 'gb' in stem else None;RUBIN=LAY['rubin'] if 'rubin' in stem else None
hits={}
for a,b in pairs:
    c=sum((rv[i] for i in rf[b]),Vector())/3;x,y,z=site(c)   # where: the centre of the other part's triangle (its parts are small)
    port=(bool(M) and abs(abs(x)-M['x'])<M['w'] and abs(z-M['z'])<M['d'] and y<.03+M['h']+.09) or (RUBIN and abs(abs(x)-RUBIN['rear']['manifoldX'][1])<.1 and z<-4.2)
    k=(ro[b][0],ro[b][1],co[a][1],port);h=hits.setdefault(k,{'n':0,'lo':[9e9]*3,'hi':[-9e9]*3})
    h['n']+=1;h['lo']=[min(h['lo'][i],(x,y,z)[i]) for i in range(3)];h['hi']=[max(h['hi'][i],(x,y,z)[i]) for i in range(3)]
clashes=0
for (name,mat,cmat,port),h in sorted(hits.items(),key=lambda kv:-kv[1]['n']):
    print('COOLING_SEAT','port' if port else 'CLASH',f"{h['n']:5d} pairs",'layer:',cmat,'| in:',name,'/',mat,'| from',h['lo'],'to',h['hi'])
    clashes+=0 if port else 1
stem=Path(bpy.data.filepath).stem
plates=[] if PART else LAY['rubin']['plates'] if 'rubin' in stem else LAY['nvl']['plates'] if 'gb' in stem else []
for p in plates:
    def inside(v,g):x,y,z=site(v);return abs(x-p['x'])<=p['w']/2-g and abs(z-p['z'])<=p['d']/2-g
    face=min((site(v)[1] for v in cv if inside(v,-.01) and abs(site(v)[1]-(p['y']-.03))<.02),default=None)   # the copper's underside
    # the tallest part of the rest under the plate, below the plate's own top (what stands higher beside a small plate,
    # a cable passing its corner, is the overlap test's business)
    top=p['y']+.03
    under,what=max(((site(rv[i])[1],ro[k]) for k,f in enumerate(rf) for i in f if inside(rv[i],.005) and site(rv[i])[1]<top),default=(None,None))
    print('COOLING_SEAT plate',p['kind'],p['x'],p['z'],'copper face',face,'tallest under',under,what,'gap',None if face is None or under is None else round(face-under,4))
print('COOLING_SEAT_CLASHES',clashes)
