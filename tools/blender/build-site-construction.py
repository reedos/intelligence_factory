"""Blender-authored construction module library for scenario-assembled site models.
These are reusable construction meshes, not semantic equipment redesigns.
"""
import bpy,math,pathlib,json
from mathutils import Vector
HERE=pathlib.Path(__file__).resolve().parent;ROOT=HERE.parent.parent
for o in list(bpy.data.objects):bpy.data.objects.remove(o,do_unlink=True)
S=bpy.context.scene
mat=bpy.data.materials.new('Construction neutral');mat.diffuse_color=(.5,.5,.5,1)
def finish(o,n):
 o.name=n;o.data.materials.append(mat);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);return o
def custom(n,verts,faces,uv=False):
 m=bpy.data.meshes.new(n);m.from_pydata(verts,[],faces);m.update();o=bpy.data.objects.new(n,m);S.collection.objects.link(o);m.materials.append(mat)
 if uv:
  m.uv_layers.new(name='UVMap')
  for poly in m.polygons:
   for li in poly.loop_indices:
    co=m.vertices[m.loops[li].vertex_index].co;m.uv_layers.active.data[li].uv=(co.x+.5,co.z+.5)
 return o
# glTF converts Blender Z to viewer Y. Construction modules are centered.
bpy.ops.mesh.primitive_cube_add(size=1);finish(bpy.context.object,'BOX')
bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name='ROUNDED_BOX';q=o.modifiers.new('Folded corner radius','BEVEL');q.width=.025;q.segments=3;bpy.ops.object.modifier_apply(modifier=q.name);finish(o,'ROUNDED_BOX')
# Faces separately authored and UV-mapped so BoxGeometry's six material slots survive.
faces=[('PX',[(.5,-.5,-.5),(.5,-.5,.5),(.5,.5,.5),(.5,.5,-.5)]),('NX',[(-.5,.5,-.5),(-.5,.5,.5),(-.5,-.5,.5),(-.5,-.5,-.5)]),('PY',[(-.5,-.5,.5),(-.5,.5,.5),(.5,.5,.5),(.5,-.5,.5)]),('NY',[(-.5,.5,-.5),(-.5,-.5,-.5),(.5,-.5,-.5),(.5,.5,-.5)]),('PZ',[(-.5,-.5,-.5),(-.5,-.5,.5),(.5,-.5,.5),(.5,-.5,-.5)]),('NZ',[(.5,.5,-.5),(.5,.5,.5),(-.5,.5,.5),(-.5,.5,-.5)])]
for name,v in faces:
 o=custom('FACE_'+name,v,[(3,2,1,0)]);m=o.data;m.uv_layers.new(name='UVMap')
 for poly in m.polygons:
  for li in poly.loop_indices:m.uv_layers.active.data[li].uv=[(0,0),(0,1),(1,1),(1,0)][m.loops[li].vertex_index]
bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=1,depth=1);finish(bpy.context.object,'CYLINDER')
# Segment variants: the viewer picks the one nearest the segment count the code asked for (large tanks get 48).
for n in [12,48]:bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=1,depth=1);finish(bpy.context.object,f'CYLINDER_{n}')
bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=1,radius2=1.3/1.85,depth=1);finish(bpy.context.object,'TAPERED_CYLINDER')
bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=1,radius2=0,depth=1);finish(bpy.context.object,'CONE')
# Authored cable topology, deformed along scenario cable curves in the viewer.
v=[];f=[];N=12
for j in range(33):
 for i in range(N):a=i/N*2*math.pi;v.append((math.cos(a),-math.sin(a),j/32))
for j in range(32):
 for i in range(N):n=j*N+i;nn=j*N+(i+1)%N;f.append((n,nn,nn+N,n+N))
custom('TUBE',v,f)
bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=1);finish(bpy.context.object,'SPHERE')
# Plane matches Three's XY plane; source normal Blender -Y -> viewer +Z.
custom('PLANE',[(-.5,0,-.5),(.5,0,-.5),(.5,0,.5),(-.5,0,.5)],[(0,1,2,3)],True)
# Ground ridge profile exported once; runtime scales radial extent only.
v=[];f=[];N=160
for i in range(N+1):
 a=i/N*2*math.pi;h=65+30*math.sin(a*5+1)+18*math.sin(a*11)+9*math.sin(a*23)
 for r,y in [(2950,-1),(3500,h),(4200,10)]:v.append((math.cos(a)*r,-math.sin(a)*r,y))
 if i<N:
  for j in range(2):n=i*3+j;f.append((n,n+3,n+4,n+1))
custom('RIDGE',v,f)
# Cooling-tower shell uses the same representative hyperboloid envelope as the map.
v=[];f=[];N=32;steps=20
for j in range(steps+1):
 y=j/steps*34;waist=34*.62;r=9+(15-9)*((waist-y)/waist)**2 if y<=waist else 9+(12-9)*((y-waist)/(34-waist))**2
 for i in range(N):a=i/N*2*math.pi;v.append((math.cos(a)*r,-math.sin(a)*r,y))
for j in range(steps):
 for i in range(N):n=j*N+i;nn=j*N+(i+1)%N;f.append((n,nn,nn+N,n+N))
custom('COOLING_TOWER',v,f)
# Upper hemisphere for planted berms.
v=[];f=[];N=24;rows=8
for j in range(rows+1):
 theta=j/rows*math.pi/2
 for i in range(N):a=i/N*2*math.pi;v.append((math.sin(theta)*math.cos(a),-math.sin(theta)*math.sin(a),math.cos(theta)))
for j in range(rows):
 for i in range(N):n=j*N+i;nn=j*N+(i+1)%N;f.append((n,nn,nn+N,n+N))
custom('DOME',v,f)
# ---- campus ground, 12/18/2026: rounded paving and planted ground with no straight edge ----
# The road plan (src/scenes/campus-road-plan.js) rounds every corner of the paving and hands the curved parts over as
# triangles (a bend's quarter ring, a kerb return, a rounded end). TRI is the one piece they are all laid from: a right
# triangle with corners at the viewer's (x, z) = (0, 0), (1, 0), (0, 1), one unit thick and centered like BOX. The
# viewer maps it onto each triangle of the plan with one matrix (campus-roads.js), as it scales BOX onto a slab.
v=[(0,0,.5),(1,0,.5),(0,-1,.5),(0,0,-.5),(1,0,-.5),(0,-1,-.5)]          # viewer (x, z) -> Blender (x, -z)
f=[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)]
custom('TRI',v,f)
# Planted ground. BED_n: a lawn with a soft, uneven outline and a slight crown, in place of a rectangular planted
# slab; MOUND_n: a low berm that runs out to nothing at its rim (level at the rim and at the top), in place of a
# half ball. Both fill a 2 x 2 square, stand one unit tall, and carry a skirt below the rim so no edge floats.
def outline(n,power,wave,phase):
 pts=[]
 for k in range(n):
  a=k/n*math.tau;c,s=math.cos(a),math.sin(a)
  w=1+sum(amp*math.sin(m*a+ph) for (m,amp),ph in zip(wave,phase))
  pts.append((math.copysign(abs(c)**(2/power),c)*w,math.copysign(abs(s)**(2/power),s)*w))
 mx=max(abs(p[0]) for p in pts);mz=max(abs(p[1]) for p in pts)
 return [(x/mx,z/mz) for x,z in pts]
def ground(name,n,rings,power,wave,phase,height):
 rim=outline(n,power,wave,phase);v=[(0,0,height(0))];f=[]
 for r in rings:
  for x,z in rim:v.append((x*r,-z*r,height(r)))
 for x,z in rim:v.append((x,-z,-.35))
 for k in range(n):f.append((0,1+k,1+(k+1)%n))
 for j in range(len(rings)):
  for k in range(n):a=1+j*n+k;b=1+j*n+(k+1)%n;f.append((a,a+n,b+n,b))
 o=custom(name,v,f);o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons));return o
WAVE=[(3,.07),(5,.045),(7,.03)]
for i,phase in enumerate([(.4,1.9,3.1),(2.3,.2,4.4),(4.6,3.3,.9)]):
 ground(f'BED_{i}',96,[.25,.5,.7,.85,.94,1],2.6,WAVE,phase,lambda r:1-r*r)
for i,phase in enumerate([(1.1,2.6,.3),(3.7,.8,5.2)]):
 ground(f'MOUND_{i}',72,[i/12 for i in range(1,13)],2.0,[(2,.06),(3,.08),(5,.04)],phase,lambda r:math.cos(r*math.pi/2)**2)
# ---- cable jackets, 12/22/2026: an open sleeve in place of a capped cylinder ----
# A fiber jacket in the hall is laid strut by strut along its route (hall.js fiberPath), 22,360 struts on GB300. As
# CYLINDER_12 each cost 44 triangles, 20 of them end caps buried in the next strut. PIPE_6 is the sleeve alone: six
# smooth sides, radius 1, length 1, centered like CYLINDER, its corners where three.js puts a six-sided cylinder's
# (viewer x = sin, z = cos), so it takes a strut's matrix unchanged. PIPE_CAP_6 is the hexagon that closes a free end:
# at the origin, facing the viewer's +Y. The viewer lays both in SiteBuilder.pipe (site-blender-construction.js).
N=6;ring=[(math.sin(i/N*math.tau),-math.cos(i/N*math.tau)) for i in range(N)]
custom('PIPE_6',[(x,y,z) for z in (-.5,.5) for x,y in ring],[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)])
custom('PIPE_CAP_6',[(x,y,0) for x,y in ring],[tuple(range(N))])
# Recalculate consistently outward normals, smooth curved modules.
import bmesh
for o in S.objects:
 if o.type!='MESH':continue
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(o.data);bm.free()
 if o.name=='PIPE_CAP_6':                                   # one flat face has no outside to find: face it up by rule
  if o.data.polygons[0].normal.z<0:o.data.flip_normals()
 if o.name in ['SPHERE','DOME','COOLING_TOWER'] or o.name.startswith(('BED_','MOUND_')):
  for p in o.data.polygons:p.use_smooth=True
 # turned modules: smooth sides, flat caps (a cap's normal is along the axis), so glTF keeps a crisp rim
 if o.name.startswith('CYLINDER') or o.name in ['TAPERED_CYLINDER','CONE','TUBE','PIPE_6']:
  for p in o.data.polygons:p.use_smooth=abs(p.normal.z)<.99
 o['ifxConstructionModule']=o.name
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'site-construction.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/site-construction.glb'),export_format='GLB',export_yup=True,export_extras=True)
