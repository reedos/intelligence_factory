"""Blender campus flagship architecture. Metres, representative original concept.
The engineering layout owns hall count, envelope length and roof plant. Two hall kinds are exported (HALL, the
single-story ~100 MW hall; HALL2, the two-story ~450 MW building); the viewer instances them and stretches a lone
short hall; office width stays fixed.
Run Blender --background --python tools/blender/build-campus-architecture.py, then npm run models:compress.
"""
import bpy, math, json, pathlib
from mathutils import Vector
HERE=pathlib.Path(__file__).resolve().parent; ROOT=HERE.parent.parent
for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
S=bpy.context.scene; S.unit_settings.system='METRIC'
def mat(name,c,metal=0,rough=.4,emission=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*c,1)
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
 if emission:p.inputs['Emission Color'].default_value=(*c,1);p.inputs['Emission Strength'].default_value=emission
 return m
pearl=mat('Ceramic-coated pearl aluminum',(.48,.55,.58),.48,.42)
shadow=mat('Recessed graphite panels',(.035,.075,.095),.55,.38)
bronze=mat('Champagne anodized reveals',(.38,.26,.14),.75,.29)
glass=mat('Office coated architectural glass',(.036,.115,.155),.72,.13)
roof=mat('Standing-seam titanium roof',(.2,.29,.34),.55,.47)
base=mat('Honed concrete plinth',(.27,.33,.35),.05,.72)
lamp=mat('Warm white recessed fixtures',(1,.67,.35),.05,.3,2.2)
black=mat('Service recess',(.014,.025,.032),.1,.7)
groups={}
SEG=[3]   # bevel segments; the two-story building's many repeated bays take one, which reads the same at campus range
for n in ['HALL','OFFICE']:
 g=bpy.data.objects.new(n,None);S.collection.objects.link(g);groups[n]=g
# Viewer X/Y-up/Z becomes Blender X/Y=-Z/Z=Y. glTF transforms back to Y-up.
def pt(p):return(p[0],-p[2],p[1])
def mesh(name,v,f,m,group,bevel=0):
 me=bpy.data.meshes.new(name);me.from_pydata([pt(p) for p in v],[],f);me.update()
 o=bpy.data.objects.new(name,me);S.collection.objects.link(o);o.parent=groups[group];me.materials.append(m)
 if bevel:
  q=o.modifiers.new('Manufactured edge radii','BEVEL');q.width=bevel;q.segments=SEG[0]
  o.modifiers.new('Weighted architectural normals','WEIGHTED_NORMAL')
 return o
def box(n,p,d,m,g,b=.04):
 v=[(p[0]+x*d[0]/2,p[1]+y*d[1]/2,p[2]+z*d[2]/2) for z in [-1,1] for y in [-1,1] for x in [-1,1]]
 return mesh(n,v,[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)],m,g,b)
def prism(n,outline,y0,y1,m,g,b=.08):
 v=[(x,y,z) for y in [y0,y1] for x,z in outline];l=len(outline)
 # roundrect runs counterclockwise in X/Z. With Y up, its forward
 # winding points down: use it for the bottom, reverse it for the top.
 f=[tuple(range(l)),tuple(range(2*l-1,l-1,-1))]+[(i,i+l,(i+1)%l+l,(i+1)%l) for i in range(l)]
 return mesh(n,v,f,m,g,b)
def roundrect(w,d,r,steps=8):
 return [(sx*(w/2-r)+r*math.cos(a),sz*(d/2-r)+r*math.sin(a)) for sx,sz,start in [(1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)] for a in [math.radians(start+i*90/steps) for i in range(steps+1)]]
def beam(n,a,b,w,d,m,g):
 A=Vector(pt(a));B=Vector(pt(b));mid=(A+B)/2
 bpy.ops.mesh.primitive_cube_add(size=1,location=mid);o=bpy.context.object;o.name=n;o.dimensions=(w,d,(B-A).length);o.rotation_euler=(B-A).to_track_quat('Z','Y').to_euler();bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.parent=groups[g];o.data.materials.append(m)
 q=o.modifiers.new('Rounded structural edge','BEVEL');q.width=min(w,d)*.18;q.segments=SEG[0];o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 return o
# Full opaque building envelope. No transparent server-hall walls.
# Hall-only materials: the graphite panels are lifted so the sun-away faces keep their form, and the roof
# reads as a single-ply membrane (seams, walkway pads, drains) rather than one flat plate.
hallGraphite=mat('Hall graphite wall panels',(.075,.1,.12),.35,.45)
membrane=mat('Hall roof membrane',(.26,.29,.3),0,.72)
seamMat=mat('Hall membrane seam',(.36,.39,.4),0,.6)
padMat=mat('Hall roof walkway pad',(.46,.46,.44),0,.85)
# The two data-hall building kinds (10/31/2026, option C; research/hardware-audit-fixes-2026-10-30-hall.md and src/model/
# engine.ts BUILDINGS). HALL: the single-story hall of about 100 MW, 340 x 130 m at Stargate Abilene's floor area per MW, 13.5 m
# tall, under the 45 ft (13.7 m) industrial cap. HALL2: the two-story building of about 450 MW, 500 x 140 m, 18 m tall, between
# the 52 ft (15.8 m) two-story example and the 63 ft (19.2 m) raised cap; a floor band marks its second floor, each bay has a
# portal per story, and stair towers stand out from both long faces. The viewer stretches a lone short hall in X and Z.
# Facade portals, panels, louvers and fixtures are representative architecture, not a surveyed building.
def portal(name,x,bay,y0,y1,z,sign,depth,group):
 # the folded portal of the old 22 m hall, normalized to a bay of `bay` metres and a rise from y0 to y1
 prof=[(0,0,0),(2.7,0,0),(7.3,16.4,1.6),(23.5,19.65,2.6),(26,21.25,1.4),(6.1,20.35,.5)]
 outline=[(x+a*bay/26,y0+b*(y1-y0)/21.25,z+sign*c*depth) for a,b,c in prof]
 v=outline+[(a,b,c+sign*.55) for a,b,c in outline];l=len(outline)
 f=[tuple(range(l)),tuple(range(l,2*l))]+[(j,(j+1)%l,(j+1)%l+l,j+l) for j in range(l)]
 mesh(name,v,f,pearl,group,.13)
 beam('Champagne portal reveal',(x+2.9*bay/26,y0+.5,z+sign*.58),(x+7.5*bay/26,y0+16.2*(y1-y0)/21.25,z+sign*(.58+1.59*depth)),.17,.2,bronze,group)
def hall_kind(g,L,D,H,stories):
 T=H+.15                      # roof deck level: the envelope stands on the 0.15 m apron
 box('Opaque compute hall envelope',(0,H/2+.15,0),(L,H,D),hallGraphite,g,.18)
 box('Continuous concrete plinth',(0,1.0,0),(L+.5,1.7,D+.5),base,g,.12)
 box('Visible roof deck',(0,T+.08,0),(L-1,.16,D-1),membrane,g,.04)
 n=int(L/2)-1
 for i in range(n):box('Membrane seam',(-L/2+1+2*i+.5,T+.185,0),(.06,.05,D-1.4),seamMat,g,0)
 for z in [-11.5,11.5]:box('Roof walkway pad',(0,T+.21,z),(L-8,.1,1.2),padMat,g,0)
 for x in range(-int(L/2)+26,int(L/2)-25,26):
  for z in [-(D/2-11),D/2-11]:box('Roof drain',(x,T+.195,z),(.6,.07,.6),black,g,0)
 bays=round(L/26);bay=L/bays
 FY=round(H/2-.5,1) if stories>1 else None
 tiers=[(2,H+1.25)] if stories==1 else [(2,FY+.45),(FY+.75,H+1.25)]
 for sign in [-1,1]:
  z=sign*(D/2+.2)
  for i in range(bays):
   x=-L/2+i*bay
   for t,(y0,y1) in enumerate(tiers):
    k=(y1-y0)/21.25
    portal('Folded structural portal' if stories==1 else 'Folded portal, story %d'%(t+1),x,bay,y0,y1,z,sign,1 if stories==1 else .7,g)
    # recessed ventilation screen high in each story's bay; no cooling-capacity assertion
    for j in range(7 if stories==1 else 4):box('Recessed facade louver',(x+15.5*bay/26,y0+(12.7+j*.75)*k if stories==1 else y0+(13.5+j*1.1)*k,z-.06*sign),(17*bay/26,.13,.3),roof,g,0)
    box('Insulated facade bay',(x+15.2*bay/26,y0+5.4*k,z+.03*sign),(17.2*bay/26,10.8*k,.18),pearl,g,.035)
    for xx in [x+10*bay/26,x+15.5*bay/26,x+21*bay/26]:box('Panel expansion reveal',(xx,y0+5.4*k,z+.14*sign),(.045,10.6*k,.035),shadow,g,0)
    beam('Recessed soffit fixture',(x+9*bay/26,y0+17*k,z+sign*2.0*(1 if stories==1 else .7)),(x+23.2*bay/26,y0+19.45*k,z+sign*2.65*(1 if stories==1 else .7)),.11,.11,lamp,g)
   if i%4==1:
    # recessed personnel door with a small canopy and a door light
    box('Personnel door',(x+15.2*bay/26,1.1+1.15,z+.2*sign),(1.1,2.3,.06),black,g,0)
    box('Door canopy',(x+15.2*bay/26,3.75,z+.75*sign),(1.9,.12,1.1),pearl,g,.03)
    box('Door light',(x+15.2*bay/26,3.62,z+.45*sign),(.4,.06,.14),lamp,g,0)
  if stories>1:
   # the second floor's line: a projecting band the length of the facade, with a drip edge under it
   box('Second-floor band',(0,FY+.6,sign*(D/2+.75)),(L+.6,.55,1.1),pearl,g,.06)
   box('Second-floor band shadow',(0,FY+.25,sign*(D/2+.55)),(L,.12,.7),shadow,g,0)
   # stair towers: one near each end and one at the middle of each long face, 4.5 m out, a door to each floor
   for sx in [-L/2+bay*1.5,0,L/2-bay*1.5]:
    zc=sign*(D/2+2.45)
    box('Stair tower',(sx,(H+1.4)/2+.15,zc),(6.2,H+1.4,4.5),pearl,g,.12)
    box('Stair tower glazing',(sx,(H+1.4)/2+.6,zc+sign*2.27),(1.6,H-1.2,.06),glass,g,0)
    for fy in [0.15,FY+.6]:
     box('Stair tower door',(sx+2.0,fy+1.2,zc+sign*2.27),(1.0,2.3,.06),black,g,0)
     box('Stair tower door light',(sx+2.0,fy+2.65,zc+sign*2.3),(.4,.06,.14),lamp,g,0)
    box('Stair tower cap',(sx,H+1.62,zc),(6.6,.28,4.9),pearl,g,.06)
 # clear roof-edge coping, below the fan plane and outside the plant rows
 for sign in [-1,1]:box('Folded perimeter coping',(0,T+.87,sign*(D/2-.3)),(L,.45,1.0),pearl,g,.12)
 # east end: service wall with deep reveals; the four dock doors stay authoritative
 for z in [-38,-30,15,23,31,39]:box('East facade folded pier',(L/2+.25,H/2+.2,z*D/90),(1.0,H-1.3,1.25),pearl,g,.12)
 box('East facade crown',(L/2+.6,T+.4,0),(2.1,1.25,D),pearl,g,.18)
for n in ['HALL2']:
 g=bpy.data.objects.new(n,None);S.collection.objects.link(g);groups[n]=g
KINDS={'HALL':(340,130,13.5,1),'HALL2':(500,140,18,2)}
for name,(L,D,H,stories) in KINDS.items():
 SEG[0]=3 if stories==1 else 1
 hall_kind(name,L,D,H,stories)
SEG[0]=3
# Office is an independently placed fixed 28x60m, three-story volume. Rounded corners,
# deep roof sails and vertical mullions create a visibly new flagship entrance.
# Curtain wall: reflective (not near-black matte) glass; no interior lighting (owner's call). Representative architecture.
officeGlass=mat('Office curtain-wall glass',(.1,.17,.21),.55,.07)
prism('Three-story office glazing',roundrect(28,60,4),.3,16.3,officeGlass,'OFFICE',.04)
for y in [.28,5.55,10.8,16.25]:
 prism('Office continuous floor fascia',roundrect(29.2,61.2,4.2),y,y+.38,pearl,'OFFICE',.09)
# Roof canopy is supported, not a floating extra floor.
prism('Aerodynamic office roof sail',roundrect(32,64,6),18.7,19.4,pearl,'OFFICE',.23)
prism('Dark canopy underside',roundrect(30.6,62.6,5.6),18.58,18.7,shadow,'OFFICE',.07)
for z in [-25,25]:
 for x in [-10,10]:beam('Roof sail supports',(x,16.5,z),(x-1.2,18.65,z),.32,.32,bronze,'OFFICE')
for z in range(-24,25,3):
 for x in [-14.04,14.04]:box('Office curtain-wall mullion',(x,8.35,z),(.22,15.6,.16),bronze,'OFFICE',.035)
for x in range(-9,10,3):
 for z in [-30.04,30.04]:box('Office end mullion',(x,8.35,z),(.16,15.6,.22),bronze,'OFFICE',.035)
# Two lower entry canopies stay within prior porch extent west of the office.
for z in [-21,21]:
 # glazed entrance vestibule with a door, tied back to the facade by the canopy beams
 box('Entrance vestibule glass',(-15.6,1.85,z),(3.2,3.1,5.2),officeGlass,'OFFICE',.02)
 box('Vestibule frame',(-15.6,3.47,z),(3.3,.14,5.3),bronze,'OFFICE',.02)
 box('Entrance door',(-17.23,1.4,z),(.04,2.2,1.8),black,'OFFICE',0)
 for dz in [-2.6,2.6]:beam('Canopy tie beam',(-21.5,4.85,z+dz),(-14.1,4.85,z+dz),.22,.3,bronze,'OFFICE')
 prism('Entry canopy',roundrect(10,11,2),4.65,5.05,pearl,'OFFICE',.12).location.x=-17.5
 for dz in [-4,4]:beam('Entry canopy support',(-21,.2,z+dz),(-21,4.65,z+dz),.28,.28,bronze,'OFFICE')
 # canopy prism above is centered before this local offset.
 o=bpy.context.scene.objects.get('Entry canopy' if z==-21 else 'Entry canopy.001')
 if o:o.location.y=-z
 box('Entry fixture',(-17.5,4.6,z),(7,.08,.18),lamp,'OFFICE',.03)
# Apply modifiers and batch by semantic group/material. Root transforms remain zero.
bpy.ops.object.select_all(action='DESELECT')
for o in list(S.objects):
 if o.type=='MESH':
  bpy.context.view_layer.objects.active=o;o.select_set(True)
  for m in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=m.name)
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
  o.select_set(False)
for g in groups.values():
 for m in list(bpy.data.materials):
  obs=[o for o in list(g.children) if o.type=='MESH' and o.data.materials and o.data.materials[0]==m]
  if len(obs)>1:
   bpy.ops.object.select_all(action='DESELECT')
   for o in obs:o.select_set(True)
   bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();obs[0].name=g.name+' '+m.name
root=bpy.data.objects.new('IFX_CAMPUS_ARCHITECTURE',None);S.collection.objects.link(root)
root['ifx']=json.dumps({'version':2,'units':'m','representative':True,'hallKinds':{k:{'envelope':[L,H,D],'stories':st,'maxFacadeHeight':H+1.4} for k,(L,D,H,st) in KINDS.items()},'officeEnvelope':[28,16,60],'authoredIn':'Blender'})
for g in groups.values():g.parent=root
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'campus-architecture.blend'))
path=ROOT/'public/models/campus-architecture.glb';bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_extras=True)
print('CAMPUS_ASSET',path.stat().st_size,'bytes',sum(len(o.data.polygons) for o in S.objects if o.type=='MESH'),'polygons')
