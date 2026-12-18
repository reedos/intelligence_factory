"""Blender-authored infrastructure symbols for the regional map, 9/28/2026.
Cartographic dimensions are deliberately exaggerated; these are not plant CAD.
Runtime places the assets at the existing illustrative plant/route coordinates.
"""
import bpy, math, json, pathlib
from mathutils import Vector
HERE=pathlib.Path(__file__).resolve().parent;ROOT=HERE.parent.parent
for o in list(bpy.data.objects):bpy.data.objects.remove(o,do_unlink=True)
S=bpy.context.scene;S.unit_settings.system='METRIC'
def mat(n,c,metal=0,rough=.4,emission=0):
 m=bpy.data.materials.new(n);m.diffuse_color=(*c,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1)
 p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
 if emission:p.inputs['Emission Color'].default_value=(*c,1);p.inputs['Emission Strength'].default_value=emission
 return m
pearl=mat('Ceramic metal casing',(.42,.5,.56),.5,.4)
dark=mat('Graphite recess',(.035,.055,.075),.4,.4)
steel=mat('Brushed structural steel',(.3,.38,.45),.75,.34)
concrete=mat('Satin concrete',(.38,.40,.42),.05,.72)
glass=mat('Photovoltaic glazing',(.015,.07,.12),.55,.22)
names=['MAP_SURFACE','GAS_PLANT','NUCLEAR_PLANT','WIND_MAST','WIND_ROTOR','SOLAR_ROW','SOLAR_SKID','SOLAR_ROAD','GRID_PYLON','HUT_SITE','TERMINAL_TRIM','GRID_SUBSTATION','COAL_PLANT','MAP_CAMPUS','MAP_HUT','MAP_TERMINAL',
 'MINI_HALL','MINI_BAY','MINI_OFFICE','MINI_TOWER','MINI_TANK','MINI_XFMR','MINI_EHOUSE','MINI_BUS','MINI_PLANT','MINI_GENSET','MINI_FUEL','MINI_BESS']
groups={}
for n in names:
 g=bpy.data.objects.new(n,None);S.collection.objects.link(g);groups[n]=g
def pt(p):return(p[0],-p[2],p[1])
def mesh(n,v,f,m,g,bevel=0,smooth=False,segs=2):
 me=bpy.data.meshes.new(n);me.from_pydata([pt(p) for p in v],[],f);me.update()
 if smooth:
  for poly in me.polygons:poly.use_smooth=True
 o=bpy.data.objects.new(n,me);S.collection.objects.link(o);o.parent=groups[g];me.materials.append(m)
 if bevel:
  q=o.modifiers.new('Manufactured radius','BEVEL');q.width=bevel;q.segments=segs
  o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 return o
def box(n,p,d,m,g,b=.04):
 v=[(p[0]+x*d[0]/2,p[1]+y*d[1]/2,p[2]+z*d[2]/2) for z in [-1,1] for y in [-1,1] for x in [-1,1]]
 return mesh(n,v,[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)],m,g,b)
def lathe(n,profile,m,g,seg=24,smooth=False,inward=False):
 v=[(r*math.cos(k*math.tau/seg),y,r*math.sin(k*math.tau/seg)) for y,r in profile for k in range(seg)]
 f=[(j*seg+k,(j+1)*seg+k,(j+1)*seg+(k+1)%seg,j*seg+(k+1)%seg) for j in range(len(profile)-1) for k in range(seg)]
 if inward:f=[tuple(reversed(q)) for q in f]
 return mesh(n,v,f,m,g,smooth=smooth)
def cyl(n,p,r,h,m,g,seg=16):
 o=lathe(n,[(-h/2,r),(h/2,r)],m,g,seg);o.location=pt(p);return o
def beam(n,a,b,r,m,g):
 A=Vector(a);B=Vector(b);d=B-A;q=d.to_track_quat('Y','Z');v=[]
 for p in [A,B]:
  for k in range(6):v.append(p+q@Vector((r*math.cos(k*math.tau/6),0,r*math.sin(k*math.tau/6))))
 f=[(k,k+6,(k+1)%6+6,(k+1)%6) for k in range(6)]
 return mesh(n,v,f,m,g)
# Map is a Blender-authored UV surface. Public geographic data remains a map
# texture generated at runtime, just as the explanatory labels do.
o=mesh('Geographic map surface',[(-.5,0,-.5),(-.5,0,.5),(.5,0,.5),(.5,0,-.5)],[(0,1,2,3)],concrete,'MAP_SURFACE')
uv=o.data.uv_layers.new(name='Map coordinates')
for loop in o.data.loops:
 # glTF flips V on export; retain the original Three CanvasTexture convention.
 co=o.data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(co.x+.5,.5-co.y)
# Gas generation: a 2x1 combined-cycle symbol. Turbine hall facing +z, a transition
# duct and heat-recovery steam generator (HRSG) behind each gas turbine, and a steel
# exhaust stack at the far (downstream) end of each HRSG, where combined-cycle
# stacks stand. Step-up transformers and a small gantry on +x, where the HV line
# leaves. Representative proportions (stacks exaggerated), not one plant's CAD.
g='GAS_PLANT'
stackSteel=steel;soot=dark;casing=steel
eave=mat('Hall eave lights',(1,.81,.54),0,.5,.7)
cladding=mat('Turbine hall cladding',(.3,.34,.37),.45,.5)
redlight=mat('Obstruction light',(1,.12,.08),0,.5,8)
box('Turbine hall',(0,4.25,3),(20,8.5,7),cladding,g,.22)
box('Standing seam roof',(0,8.6,3),(20.5,.3,7.5),pearl,g,.14)
for x in [-8,-4,0,4,8]:
 box('Intake bay',(x,3.4,6.55),(3.1,5.6,.24),steel,g,.08)
 for y in [1.2,1.8,2.4,3,3.6,4.2,4.8,5.4]:box('Vent louver',(x,y,6.72),(2.9,.13,.18),pearl,g,0)
box('Eave light strip',(0,7.75,6.62),(19,.22,.12),eave,g,.02)
for x in [-5,5]:
 # transition duct: flares from the turbine exhaust (hall back wall) to the HRSG inlet
 a0,a1=(1.3,1.6),(1.6,2.75);z0,z1=-.5,-3.1
 v=[(x+sx*w,h0+sy*hh,z) for z,(w,hh),h0 in [(z0,a0,3.2),(z1,a1,2.9)] for sy in [-1,1] for sx in [-1,1]]
 mesh('Transition duct',v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],casing,g)
 box('HRSG casing',(x,2.9,-7.6),(3.2,5.8,9),casing,g,.12)
 for z in [-4.4,-7.6,-10.8]:box('HRSG stiffener',(x,2.95,z),(3.45,5.95,.22),steel,g,0)
 box('HRSG roof walkway',(x,5.9,-7.6),(3.5,.14,9.3),steel,g,.02)
 box('Breeching duct',(x,2.6,-12.6),(2.3,3.4,1.4),casing,g,.08)
 o=lathe('Steel exhaust stack',[(0,1.3),(17.4,1.15),(18,1.15)],stackSteel,g,20);o.location=pt((x,0,-13.6))
 o=lathe('Stack soot band',[(17.4,1.18),(18.02,1.18)],soot,g,20);o.location=pt((x,0,-13.6))
 o=lathe('Stack platform',[(12.5,1.2),(12.5,1.9),(12.65,1.9),(12.65,1.2)],steel,g,20);o.location=pt((x,0,-13.6))
 box('CEMS gallery',(x,13.3,-12.1),(1.1,1.2,.8),pearl,g,.05)
 cyl('Stack obstruction light',(x,18.15,-13.6),.22,.3,redlight,g,8)
# generator step-up transformers and the line gantry the HV route leaves from
for z in [1,5]:
 box('GSU transformer',(13,1.6,z),(3,3.2,2.6),steel,g,.12)
 for i in range(4):box('GSU radiator',(11.3,1.4,z-.9+i*.6),(.35,2.4,.4),steel,g,0)
 for dz in [-.7,0,.7]:cyl('GSU bushing',(13.5,3.9,z+dz),.13,1.4,pearl,g,8)
for z in [.6,5.4]:beam('Line gantry post',(16,0,z),(16,7,z),.14,steel,g)
box('Line gantry beam',(16,7,3),(.3,.3,5.4),steel,g,.02)
# Nuclear generation: two natural-draft cooling towers standing on a ring of
# X-braced columns (the open air inlet), a containment building beside them, a
# turbine hall and a switchyard where the HV line leaves. Tower proportions follow
# the usual hyperboloid (height about 1.1x base diameter); representative, not
# any one plant.
g='NUCLEAR_PLANT'
towerConcrete=mat('Tower concrete',(.55,.55,.52),.02,.85)
towerInside=dark
nuc=mat('Nuclear aviation light',(1,.1,.06),0,.5,6)
H2=34;lip=H2*.06;waist=H2*.62
def tr(y):return 9+(15-9)*((waist-y)/waist)**2 if y<=waist else 9+(12-9)*((y-waist)/(H2-waist))**2
profile=[(lip+(H2-lip)*i/22,tr(lip+(H2-lip)*i/22)) for i in range(23)]
for x in [-17,17]:
 o=lathe('Cooling tower shell',profile,towerConcrete,g,48,smooth=True);o.location=pt((x,0,0))
 o=lathe('Tower shell interior',[(y,r-.35) for y,r in profile[8:]],towerInside,g,48,smooth=True,inward=True);o.location=pt((x,0,0))
 o=lathe('Tower rim',[(33.7,11.9),(34,12.15),(34,11.65),(33.7,11.45)],pearl,g,48);o.location=pt((x,0,0))
 cyl('Tower basin',(x,.2,0),tr(lip)-.3,.4,towerInside,g,32)
 rb=tr(lip)-.25;n=28
 for k in range(n):
  a0=k*math.tau/n;a1=(k+1)*math.tau/n
  p0=(x+rb*math.cos(a0),0,rb*math.sin(a0));p1=(x+rb*math.cos(a1),0,rb*math.sin(a1))
  q0=(x+rb*math.cos(a0),lip+.1,rb*math.sin(a0));q1=(x+rb*math.cos(a1),lip+.1,rb*math.sin(a1))
  beam('Inlet column',p0,q1,.16,towerConcrete,g);beam('Inlet column',p1,q0,.16,towerConcrete,g)
 for a in [0,2.1,4.2]:cyl('Tower rim light',(x+12*math.cos(a),34.15,12*math.sin(a)),.2,.25,nuc,g,8)
# reactor island beside the towers: containment, turbine hall, switchyard
cyl('Containment cylinder',(42,7.5,-2),7,15,pearl,g,32)
o=lathe('Containment dome',[(15+5*math.sin(i*math.pi/40),7*math.cos(i*math.pi/40)) for i in range(21)],pearl,g,32,smooth=True);o.location=pt((42,0,-2))
box('Turbine building',(42,3.2,12),(12,6.4,14),cladding,g,.15)
box('Turbine building roof',(42,6.5,12),(12.4,.25,14.4),pearl,g,.05)
for z in [9,15]:
 box('Main transformer',(51,1.5,z),(3,3,2.4),steel,g,.1)
 for dz in [-.6,0,.6]:cyl('Transformer bushing',(51.4,3.7,z+dz),.12,1.3,pearl,g,8)
for z in [9.5,14.5]:beam('Switchyard gantry post',(55,0,z),(55,6.5,z),.13,steel,g)
box('Switchyard gantry beam',(55,6.5,12),(.3,.3,5.6),steel,g,.02)
# Wind mast and a three-bladed rotor, normalized to blade radius 1 for native
# animation (runtime scales it to R=10 on a 16.5 hub: rotor diameter about 1.2x
# hub height, near the US 2023 average of 133.8 m on 103.4 m hubs, LBNL).
# Slender blades, an ogive spinner, a tapered tower and a nacelle with a cooler
# and an aviation light. The rotor turns about local +y, which faces upwind.
bladeWhite=mat('Turbine off-white',(.78,.8,.8),0,.45)
aviation=mat('Aviation light',(1,.1,.06),0,.5,6)
g='WIND_MAST';o=lathe('Tapered wind tower',[(0,.35),(15.9,.22)],bladeWhite,g,16)
box('Nacelle',(0,16.5,-.35),(1.15,1.1,2.5),bladeWhite,g,.34)
box('Nacelle cooler',(0,17.14,-1.15),(.75,.24,.55),bladeWhite,g,.05)
cyl('Nacelle aviation light',(0,17.12,.1),.13,.16,aviation,g,8)
g='WIND_ROTOR'
o=lathe('Ogive spinner',[(-.03,.062),(.03,.06),(.07,.05),(.1,.034),(.125,.016),(.14,.003)],bladeWhite,g,16)
cone=math.tan(math.radians(3.5))
# plan form: x = span (0..1), z = chord; a round root to 5% span, max chord about
# 0.075 R near a quarter span, tapering to about 0.02 R at the tip
poly=[(.02,-.034),(.05,-.034),(.12,-.032),(.24,-.03),(.45,-.024),(.7,-.015),(.9,-.009),(1,-.005),
      (1,.011),(.9,.016),(.7,.024),(.45,.035),(.24,.045),(.12,.04),(.05,.034),(.02,.034)]
for i in range(3):
 a=i*math.tau/3
 v=[]
 for side in [-1,1]:
  for x,z in poly:
   t=(.02-.014*x)*side;z2=z-.02*x*x
   v.append((x*math.cos(a)-z2*math.sin(a),t+x*cone,x*math.sin(a)+z2*math.cos(a)))
 l=len(poly);f=[tuple(range(l-1,-1,-1)),tuple(range(l,l*2))]+[(j,(j+1)%l,(j+1)%l+l,j+l) for j in range(l)]
 mesh('Slender turbine blade',v,f,bladeWhite,g)
# One single-axis tracker row, running north-south (runtime z) with its modules
# turned about the row axis toward the west. Nearly all new US utility-scale PV
# tracks on one axis (LBNL). Two modules in portrait (2.6 wide) across a torque
# tube on driven piles, one slew drive at mid-row, 32 long. Runtime sets rows at a
# 6.5 pitch (ground coverage ratio 0.4) in blocks of ten between gravel roads.
g='SOLAR_ROW'
pvGlass=mat('Tracker module glass',(.03,.1,.19),.3,.08,.45)
pvFrame=mat('Module frame aluminum',(.62,.66,.7),.8,.3)
TILT=math.radians(15);AX=1.0;RL=32;RW=2.6
def tbox(n,c,d,m,g):
 # a box turned about the row axis (z) through (0, AX)
 v=[]
 for z in [-1,1]:
  for y in [-1,1]:
   for x in [-1,1]:
    px,py=c[0]+x*d[0]/2,c[1]+y*d[1]/2-AX
    v.append((px*math.cos(TILT)-py*math.sin(TILT),AX+px*math.sin(TILT)+py*math.cos(TILT),c[2]+z*d[2]/2))
 return mesh(n,v,[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)],m,g)
tbox('Module plane',(0,AX+.12,0),(RW,.05,RL),pvGlass,g)
for z in [-RL/2+i*1.6 for i in range(1,20)]:tbox('Module seam',(0,AX+.15,z),(RW,.01,.05),pvFrame,g)
tbox('Portrait gap',(0,AX+.15,0),(.04,.01,RL),pvFrame,g)
for x in [-RW/2,RW/2]:tbox('Module frame edge',(x,AX+.13,0),(.06,.04,RL),pvFrame,g)
beam('Torque tube',(0,AX,-RL/2),(0,AX,RL/2),.07,steel,g)
for z in [-RL/2+i*4 for i in range(9)]:box('Driven pile',(0,AX/2,z),(.1,AX,.1),steel,g,0)
box('Slew drive',(0,AX-.04,0),(.3,.3,.35),steel,g,0)
# Inverter skid, one per block: a concrete pad, two central inverters, a pad-mount
# medium-voltage transformer with cooling fins and a small work light. Representative.
g='SOLAR_SKID'
skidLamp=mat('Skid work lamp',(1,.78,.45),0,.5,5)
box('Skid pad',(0,.12,0),(5.2,.24,2.6),concrete,g,.03)
for x in [-1.6,-.2]:box('Central inverter',(x,.95,0),(1.2,1.4,1.6),pearl,g,.05)
box('MV transformer',(1.55,.85,0),(1.3,1.2,1.4),steel,g,.05)
for z in [-.8,.8]:box('Transformer fins',(1.55,.8,z),(1.1,.95,.2),steel,g,0)
cyl('Skid lamp',(0,1.75,1.05),.12,.14,skidLamp,g,8)
# Gravel access road, a unit strip the runtime stretches to each road's length.
g='SOLAR_ROAD'
gravel=mat('Access road gravel',(.3,.29,.26),0,.95)
box('Gravel road',(0,.05,0),(1,.06,1),gravel,g,0)
# Transmission pylon symbol: tapered four-leg lattice braced on all four faces,
# two crossarms with three insulator strings a side, shield-wire peaks. Runtime
# turns each tower square to its line and hangs the line from an insulator tip.
g='GRID_PYLON'
galv=mat('Galvanized lattice',(.45,.48,.5),.6,.55)
glassIns=mat('Insulator glass',(.36,.5,.46),.1,.25)
for x in [-1,1]:
 for z in [-1,1]:beam('Pylon leg',(x*.9,0,z*.7),(x*.22,6,z*.22),.09,galv,g)
hx=lambda y:.9-(.9-.22)*y/6;hz=lambda y:.7-(.7-.22)*y/6
for y in [0,3]:
 y1=y+3
 for s2 in [-1,1]:
  beam('Pylon diagonal',(-hx(y),y,s2*hz(y)),(hx(y1),y1,s2*hz(y1)),.05,galv,g)
  beam('Pylon diagonal',(hx(y),y,s2*hz(y)),(-hx(y1),y1,s2*hz(y1)),.05,galv,g)
  beam('Pylon diagonal',(s2*hx(y),y,-hz(y)),(s2*hx(y1),y1,hz(y1)),.05,galv,g)
  beam('Pylon diagonal',(s2*hx(y),y,hz(y)),(s2*hx(y1),y1,-hz(y1)),.05,galv,g)
for y,w in [(4.5,3.2),(6,4)]:
 box('Pylon crossarm',(0,y,0),(w,.18,.25),galv,g,0)
 for sx in [-1,1]:
  for k in range(3):
   x=sx*(w/2-.12-k*.52)
   if k==0 and w==4:x=sx*1.6
   beam('Insulator string',(x,y,0),(x,y-.7,0),.08,glassIns,g)
for sx in [-1,1]:beam('Shield-wire peak',(sx*.22,6,0),(sx*.8,7.1,0),.06,galv,g)
# The regional HV lines end at the substation yard built into the MAP_CAMPUS symbol below.
gravel=mat('Crushed rock yard',(.13,.14,.15),0,.95)
# Amplifier hut site dressing, placed with each MAP_HUT shelter: a gravel
# apron and a chain-link fence around it, a wall-pack HVAC unit on the -x end, a
# door lamp and a small roof beacon. Representative, not one carrier's standard.
g='HUT_SITE'
hutLamp=mat('Hut door lamp',(1,.83,.36),0,.5,3)
for c,d in [((0,.08,3.1),(9,.12,.9)),((0,.08,-3.1),(9,.12,.9)),((4,.08,0),(1,.12,5.3)),((-4,.08,0),(1,.12,5.3))]:box('Gravel apron',c,d,gravel,g,0)
for i in range(10):
 for z in [-3.5,3.5]:box('Fence post',(-4.5+i,.5,z),(.07,1,.07),steel,g,0)
for i in range(8):
 for x in [-4.5,4.5]:box('Fence post',(x,.5,-3.5+i),(.07,1,.07),steel,g,0)
for y in [.35,.95]:
 for z in [-3.5,3.5]:box('Fence rail',(0,y,z),(9,.04,.04),steel,g,0)
 for x in [-4.5,4.5]:box('Fence rail',(x,y,0),(.04,.04,7),steel,g,0)
box('Wall-pack HVAC',(-3.28,1.7,0),(.5,1.4,1.2),pearl,g,.05)
o=lathe('HVAC fan grille',[(0,.42),(.04,.42)],steel,g,16);o.rotation_euler.y=math.pi/2;o.location=pt((-3.55,1.7,0))
box('Door lamp',(1.5,2.92,2.1),(1.1,.09,.12),hutLamp,g,0)
cyl('Roof beacon mast',(2.4,3.5,1.5),.1,.35,steel,g,8)
cyl('Roof beacon',(2.4,3.74,1.5),.16,.14,hutLamp,g,10)
# Line terminal trim, placed with each MAP_TERMINAL: a lit fiber-entrance
# vault on the east wall, where the DWDM route ends. (The gold crown fixture is
# part of MAP_TERMINAL itself, below.)
g='TERMINAL_TRIM'
goldLamp=mat('Fiber gold lamp',(1,.83,.36),0,.5,4)
box('Fiber entrance vault',(5.3,.18,0),(.9,.36,1.1),dark,g,.04)
box('Vault gold rim',(5.3,.39,0),(1.0,.08,1.2),goldLamp,g,0)
# Grid substation: a utility transmission switchyard where a remote campus takes
# its grid supply. A fenced yard, a line gantry at each end (lines
# from the plants land on the -x gantry, the campus line leaves from the +x one),
# a rigid bus on post insulators between them, a row of dead-tank breakers, two
# power transformers and a control house, with a few yard lights so it reads at
# night. Two materials (galvanized steel, yard lights) keep it to two draws; the
# map shows through as the yard floor. Runtime turns +x toward the campus.
# Representative, not any real station.
g='GRID_SUBSTATION'
yardLamp=mat('Substation yard light',(1,.86,.6),0,.5,3)
for i in range(12):
 for z in [-8,8]:box('Yard fence post',(-11+i*2,1.1,z),(.12,1.6,.12),galv,g,0)
for i in range(9):
 for x in [-11,11]:box('Yard fence post',(x,1.1,-8+i*2),(.12,1.6,.12),galv,g,0)
for y in [.8,1.8]:
 for z in [-8,8]:box('Yard fence rail',(0,y,z),(22,.06,.06),galv,g,0)
 for x in [-11,11]:box('Yard fence rail',(x,y,0),(.06,.06,16),galv,g,0)
for x in [-9.5,9.5]:
 for z in [-3.4,3.4]:beam('Line gantry column',(x,0,z),(x,7,z),.16,galv,g)
 box('Line gantry beam',(x,7,0),(.34,.34,7.2),galv,g,.02)
 for z in [-2.2,0,2.2]:beam('Gantry insulator string',(x,7,z),(x,5.9,z),.1,galv,g)
for x in [-6.5,-2,2.5,7]:
 for z in [-2.2,0,2.2]:
  beam('Bus support post',(x,0,z),(x,3.6,z),.1,galv,g)
  beam('Bus post insulator',(x,3.6,z),(x,5,z),.13,galv,g)
for z in [-2.2,0,2.2]:beam('Rigid bus tube',(-9.5,5.05,z),(9.5,5.05,z),.08,galv,g)
for z in [-2.2,0,2.2]:
 box('Dead-tank breaker',(-4.2,1.3,z),(1.6,.9,.9),galv,g,.08)
 for dx in [-.5,.5]:beam('Breaker bushing',(-4.2+dx,1.7,z),(-4.2+dx*1.8,3.4,z),.11,galv,g)
for z in [-5.2,5.2]:
 box('Power transformer tank',(4.2,1.9,z),(4.4,3.2,2.8),galv,g,.12)
 for i in range(5):box('Transformer radiator',(2.4+i*.9,1.7,z+(1.75 if z>0 else -1.75)),(.35,2.4,.7),galv,g,0)
 for dz in [-.8,0,.8]:beam('Transformer bushing',(5.2,3.5,z+dz),(5.2,5,z+dz),.14,galv,g)
box('Control house',(-7.6,1.6,5.6),(4,2.6,3),galv,g,.1)
box('Control house roof',(-7.6,3,5.6),(4.3,.2,3.3),galv,g,.03)
box('Control house door lamp',(-6.6,2.55,4.02),(.8,.1,.12),yardLamp,g,0)
for x,z in [(-10.4,-7.4),(10.4,7.4),(10.4,-7.4),(-10.4,7.4)]:
 beam('Yard light pole',(x,0,z),(x,4.2,z),.08,galv,g)
 box('Yard floodlight',(x,4.3,z),(.6,.22,.6),yardLamp,g,0)
# Coal generation: a tall boiler house beside a lower turbine hall, a flue-gas
# scrubber and one tall concrete chimney, a coal pile fed to the boiler by an
# inclined conveyor, and generator step-up transformers and a line gantry on +x
# like the gas plant's. Representative proportions (chimney exaggerated), not any
# one plant.
g='COAL_PLANT'
chimney=mat('Coal plant concrete and steel',(.5,.5,.48),.2,.7)
box('Boiler house',(-2,10.3,-3),(9,20,9),chimney,g,.2)
box('Boiler house roof',(-2,20.45,-3),(9.4,.3,9.4),chimney,g,.05)
box('Turbine hall',(1,4.2,5),(18,8,7),chimney,g,.2)
box('Turbine hall roof',(1,8.35,5),(18.4,.3,7.4),chimney,g,.05)
box('Flue gas scrubber',(-9,4.3,-9),(5,8.2,5),chimney,g,.15)
box('Flue duct',(-5.2,12,-6.2),(4,2.2,2.2),chimney,g,.05)
box('Scrubber outlet duct',(-11.6,7.5,-10.5),(2.6,1.8,1.8),chimney,g,.05)
o=lathe('Concrete chimney',[(0,2.1),(33.4,1.3),(34,1.3)],chimney,g,20);o.location=pt((-14,0,-12))
o=lathe('Chimney soot band',[(33,1.33),(34.02,1.33)],dark,g,20);o.location=pt((-14,0,-12))
v=[(-9,0,-21),(9,0,-21),(9,0,-15),(-9,0,-15),(-6.5,3.2,-18),(6.5,3.2,-18)]
mesh('Coal pile',[(x,y,z) for x,y,z in v],[(0,1,2,3),(4,5,1,0),(5,4,3,2),(4,0,3),(5,2,1)],dark,g)
beam('Coal conveyor',(0,.5,-16),(-.5,16,-7.6),.45,chimney,g)
beam('Conveyor trestle',(-.25,0,-12),(-.25,8.3,-12),.15,chimney,g)
for z in [1,5]:
 box('GSU transformer',(13,1.6,z),(3,3.2,2.6),chimney,g,.12)
 for dz in [-.7,0,.7]:beam('GSU bushing',(13.5,3.2,z+dz),(13.5,4.6,z+dz),.13,chimney,g)
for z in [.6,5.4]:beam('Line gantry post',(16,0,z),(16,7,z),.14,chimney,g)
box('Line gantry beam',(16,7,3),(.3,.3,5.4),chimney,g,.02)
# Map symbols for a campus, an amplifier hut and a line terminal. They moved here from build-campus-catalog.py
# on 10/11/2026 so the first view loads one GLB instead of the whole campus catalog. They keep the catalog's
# finishes, three-segment box bevels and primitive cylinders and rings, so they look as they did; the local
# names below shadow this file's own pearl, steel and cyl inside the function only.
def map_symbols():
 pearl=mat('Ceramic-coated pearl aluminum',(.48,.55,.58),.48,.42)
 shadow=mat('Recessed graphite panels',(.035,.075,.095),.55,.38)
 bronze=mat('Champagne anodized reveals',(.38,.26,.14),.75,.29)
 base=mat('Honed concrete plinth',(.27,.33,.35),.05,.72)
 lamp=mat('Warm white recessed fixtures',(1,.67,.35),.05,.3,2.2)
 black=mat('Service recess',(.014,.025,.032),.1,.7)
 steel=mat('Mechanical brushed steel',(.34,.42,.46),.8,.35)
 white=mat('Equipment ceramic white',(.72,.77,.76),.3,.39)
 def box(n,p,d,m,g,b=.04):
  v=[(p[0]+x*d[0]/2,p[1]+y*d[1]/2,p[2]+z*d[2]/2) for z in [-1,1] for y in [-1,1] for x in [-1,1]]
  return mesh(n,v,[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)],m,g,b,segs=3)
 def cyl(n,p,r,h,m,g,axis='y',segments=24):
  bpy.ops.mesh.primitive_cylinder_add(vertices=segments,radius=r,depth=h,location=pt(p));o=bpy.context.object;o.name=n;o.parent=groups[g];o.data.materials.append(m)
  if axis=='x':o.rotation_euler.y=math.pi/2
  if axis=='z':o.rotation_euler.x=math.pi/2
  q=o.modifiers.new('Turned edge','BEVEL');q.width=min(r,h)*.08;q.segments=2;o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');return o
 def ring(n,p,r,minor,m,g,major=32,minor_seg=8):
  bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=minor,major_segments=major,minor_segments=minor_seg,location=pt(p));o=bpy.context.object;o.name=n;o.parent=groups[g];o.data.materials.append(m);return o
 g='MAP_CAMPUS'
 # Map symbol for a campus (the across-map level instances it, uniformly scaled). Two halls with vertical
 # pilasters, a warm clerestory band and bright eave lamps on both long edges so the icon holds at map
 # distances, six rooftop cooler fans per hall, and a small substation yard at the -X edge of the plinth
 # (fenced pad, two transformers, a gantry and a glowing bus) for the grid routes to end at.
 clere=mat('Symbol warm clerestory',(1,.83,.6),0,.4,1.2)
 hvGlow=mat('Symbol HV bus glow',(.72,.62,1),0,.3,2.0)
 box('Campus symbol plinth',(0,.3,0),(34,.6,26),base,g,.2)
 for z in [-6,6]:
  box('Campus symbol hall',(2,3.1,z),(24,5,8),shadow,g,.2)
  box('Folded symbol roof',(2,5.73,z),(24.8,.35,8.4),pearl,g,.13)
  for sz in [-1,1]:
   for i in range(7):box('Symbol pilaster',(-9.6+i*3.9,3.0,z+sz*4.12),(.5,4.8,.3),pearl,g,.04)
   for i in range(6):box('Symbol bay',(-7.65+i*3.9,2.5,z+sz*4.03),(2.6,3.2,.1),pearl,g,.04)
   box('Symbol clerestory band',(2,4.95,z+sz*4.05),(23,.45,.08),clere,g,0)
   box('Symbol roof edge light',(2,5.98,z+sz*4.1),(22.5,.3,.3),lamp,g,.04)
  for i in range(6):
   cyl('Symbol cooler fan',(-7.5+i*3.8,6.03,z),.9,.06,black,g,'y',16);ring('Symbol fan ring',(-7.5+i*3.8,6.05,z),.92,.08,steel,g,20,4)
 box('Campus symbol service wing',(-14,2.1,0),(6,3,10),steel,g,.15)
 # substation yard at the plinth edge
 box('Symbol substation pad',(-21.5,.2,0),(8,.4,11),base,g,.05)
 for x in [-25.3,-17.7]:
  for zz in [-5.3,-2.65,0,2.65,5.3]:box('Symbol fence post',(x,1.0,zz),(.12,1.6,.12),steel,g,0)
  box('Symbol fence rail',(x,1.75,0),(.08,.08,10.6),steel,g,0)
 for zz in [-5.3,5.3]:box('Symbol fence rail',(-21.5,1.75,zz),(7.6,.08,.08),steel,g,0)
 for zz in [-2.3,2.3]:
  box('Symbol transformer',(-20.2,1.45,zz),(2.4,2.1,2.6),pearl,g,.08)
  for dz in [-.7,0,.7]:cyl('Symbol bushing',(-21.0,2.9,zz+dz),.12,.9,steel,g,'y',8)
 for zz in [-4.4,4.4]:box('Symbol gantry column',(-23.6,2.5,zz),(.35,4.6,.35),steel,g,0)
 box('Symbol gantry beam',(-23.6,4.75,0),(.35,.35,9.2),steel,g,0)
 box('Symbol HV bus',(-22.4,3.6,0),(.22,.22,8.0),hvGlow,g,0)
 g='MAP_HUT'
 box('Fiber shelter plinth',(0,.15,0),(6.5,.3,4.5),base,g,.12)
 box('Fiber shelter casing',(0,1.65,0),(6,3,4),white,g,.2)
 box('Fiber shelter folded roof',(0,3.2,0),(6.5,.28,4.5),steel,g,.12)
 box('Shelter recessed door',(1.5,1.55,2.015),(1.2,2.35,.06),shadow,g,.035)
 box('Shelter door handle',(1.91,1.55,2.075),(.06,.43,.08),bronze,g,.014)
 for y in [.75+i*.21 for i in range(9)]:box('Shelter ventilation louver',(-1.2,y,2.04),(1.9,.09,.13),steel,g,.025)
 for x in [-2.7,2.7]:box('Shelter corner extrusion',(x,1.65,2.06),(.15,2.85,.18),pearl,g,.04)
 g='MAP_TERMINAL'
 box('Line terminal foundation',(0,.2,0),(8.8,.4,6.8),base,g,.15)
 box('Line terminal enclosure',(0,2.2,0),(8,4,6),shadow,g,.2)
 box('Line terminal crown',(0,4.28,0),(8.6,.35,6.6),pearl,g,.14)
 for x in [-3,-1,1,3]:box('Terminal face panel',(x,2.2,3.04),(1.75,3.45,.16),white,g,.035)
 box('Terminal entrance',(0,1.5,3.16),(1.1,2.55,.1),steel,g,.04)
 # the crown fixture carries the data layer's gold (#ffd35c) onto the building, so the regional map needs no
 # separate trim strip in front of it
 termGold=mat('Terminal gold fixture',(1,.83,.36),0,.5,4)
 box('Terminal fixture',(0,4.03,3.24),(7,.12,.12),termGold,g,.02)
map_symbols()
# Campus miniature modules, 12/18/2026. The map draws each campus as a shrunken copy of its own level
# (src/scenes/across.js from campus-layout.js): the halls in their real count and places, the substation, the
# cooling yard, the generators, fuel and batteries. Those were plain boxes. Each kind is now a small model, authored
# here at the size the map draws it at (across.js: heights raised, and small equipment widened as far as the next
# piece in its row or grid allows, its GROW table), then squeezed by its group into a unit box (x and z from -.5 to
# .5, y from 0 to 1), so the map places it with one matrix and it stretches to each scenario's own size. Cooling
# tower cells are drawn touching, as one bank with a fan stack a cell. A hall is one MINI_HALL body plus a
# MINI_BAY per 25 m of its length (pilaster, wall panel and a row of rooftop units), so a 70 m hall and a 500 m hall
# keep the same detail size. Representative shapes, not one vendor's equipment; a few hundred triangles a piece at
# most, and faintly self-lit so they read on the night map.
def mini_campus():
 import bmesh
 roof=mat('Mini pale roof',(.78,.81,.83),.15,.5,.14)
 wall=mat('Mini graphite wall',(.085,.11,.14),.45,.42,.03)
 case=mat('Mini equipment casing',(.72,.76,.78),.25,.48,.06)
 gear=mat('Mini rooftop plant',(.3,.37,.44),.55,.4,.05)
 galv=mat('Mini galvanized steel',(.42,.48,.52),.75,.38,.05)
 recess=mat('Mini dark recess',(.025,.035,.045),.2,.65)
 base=mat('Mini concrete base',(.36,.38,.4),.05,.75,.04)
 tank=mat('Mini transformer tank',(.2,.25,.3),.5,.42,.04)
 tan=mat('Mini generator enclosure',(.6,.55,.45),.3,.5,.08)
 warm=mat('Mini warm window light',(1,.8,.55),0,.4,1.6)
 def solid(n,v,f,m,g,bevel=0,segs=1,crease=.7):
  # faces turned outward; edges sharper than `crease` (radians) stay crisp, the rest shade round
  me=bpy.data.meshes.new(n);me.from_pydata([pt(p) for p in v],[],f);me.update()
  bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
  for q in bm.faces:q.smooth=True
  for e in bm.edges:e.smooth=bool(bevel) or not(len(e.link_faces)==2 and e.calc_face_angle()>crease)
  bm.to_mesh(me);bm.free()
  o=bpy.data.objects.new(n,me);S.collection.objects.link(o);o.parent=groups[g];me.materials.append(m)
  if bevel:
   q=o.modifiers.new('Manufactured radius','BEVEL');q.width=bevel;q.segments=segs
   o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
  return o
 def bx(n,c,d,m,g,b=0,segs=1):
  v=[(c[0]+x*d[0]/2,c[1]+y*d[1]/2,c[2]+z*d[2]/2) for z in [-1,1] for y in [-1,1] for x in [-1,1]]
  return solid(n,v,[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)],m,g,b,segs)
 def turn(n,prof,m,g,at=(0,0,0),axis='y',seg=16,caps=(True,True)):
  # a turned part: prof lists (distance along the axis, radius) from one end to the other; caps close the ends
  def P(a,c,s):return{'y':(at[0]+c,at[1]+a,at[2]+s),'x':(at[0]+a,at[1]+c,at[2]+s),'z':(at[0]+c,at[1]+s,at[2]+a)}[axis]
  v=[P(a,r*math.cos(k*math.tau/seg),r*math.sin(k*math.tau/seg)) for a,r in prof for k in range(seg)]
  f=[(j*seg+k,(j+1)*seg+k,(j+1)*seg+(k+1)%seg,j*seg+(k+1)%seg) for j in range(len(prof)-1) for k in range(seg)]
  if caps[0]:f.append(tuple(range(seg)))
  if caps[1]:f.append(tuple((len(prof)-1)*seg+k for k in range(seg)))
  return solid(n,v,f,m,g)
 def unit(g,w,h,d):groups[g].scale=(1/w,1/d,1/h)   # Blender axes: x, depth, height
 # data hall body, drawn at 300 x 68 x 130: plinth, dark walls under a pale roof slab with a parapet, and a warm
 # clerestory band under each eave. The parapet's top is the unit box's top, where across.js lays its lit roof edges.
 g='MINI_HALL';unit(g,300,68,130)
 bx('Hall plinth',(0,1.5,0),(298,3,128),base,g)
 bx('Hall walls',(0,32,0),(294,60,124),wall,g,1.6,2)
 bx('Hall roof slab',(0,64,0),(300,4,130),roof,g,.9,1)
 for sz in [-1,1]:
  bx('Hall parapet',(0,67,sz*64),(300,2,2),roof,g)
  bx('Hall clerestory',(0,55,sz*62.1),(286,3.5,.5),warm,g)
 for sx in [-1,1]:bx('Hall parapet end',(sx*149,67,0),(2,2,126),roof,g)
 # one 25 m bay of a hall: a pilaster between two pale wall panels on each long face, six rooftop units across the roof
 g='MINI_BAY';unit(g,25,68,130)
 for sz in [-1,1]:
  bx('Bay pilaster',(0,32,sz*62.8),(2.6,58,1.6),roof,g)
  for sx in [-1,1]:bx('Bay wall panel',(sx*7.1,24,sz*62.15),(9.6,34,.5),case,g)
 for z in [-50,-30,-10,10,30,50]:
  bx('Rooftop unit',(0,69,z),(19,6,13),gear,g)
  bx('Rooftop unit fan deck',(0,72.15,z),(15.5,.4,9.6),recess,g)
 # the office block at a hall's west end, drawn at 24 x 38 x 56: a rounded pale volume with a lit glazing band
 g='MINI_OFFICE';unit(g,24,38,56)
 bx('Office block',(0,17,0),(23,34,56),case,g,3.2,2)
 bx('Office roof cap',(1,36,0),(19,4,50),roof,g,.8,1)
 bx('Office glazing',(-11.6,19,0),(.5,8,44),warm,g)
 bx('Office entrance',(-11.65,6,0),(.5,9,9),recess,g)
 # one cell of a cooling tower bank, 12 x 27.5 x 15 (the cells stand 12 m apart, so the casings meet): basin, casing
 # with an air inlet on each long face, fan stack and fan
 g='MINI_TOWER';unit(g,12,27.5,15)
 bx('Tower basin',(0,.8,0),(12,1.6,15),base,g)
 bx('Tower casing',(0,9.6,0),(12,16,14.2),case,g,.3,1)
 for sz in [-1,1]:bx('Tower air inlet',(0,5,sz*7.16),(10.2,4.6,.3),recess,g)
 turn('Tower fan stack',[(17.6,5.1),(20.6,4.55),(24,4.65),(27.5,5.3)],case,g,seg=12,caps=(False,False))
 turn('Tower fan',[(26.9,5.0),(27,5.0)],recess,g,seg=12,caps=(False,True))
 turn('Tower fan hub',[(27,1.0),(27.5,.8)],galv,g,seg=6,caps=(False,True))
 # storage tank, 31.2 x 30 x 31.2: shell, low cone roof, a rim ring and a vent
 g='MINI_TANK';unit(g,31.2,30,31.2)
 turn('Tank shell',[(0,15.2),(24,15.2),(28.6,2.4),(29,2.1)],case,g,seg=32,caps=(False,True))
 turn('Tank rim',[(23,15.55),(24.8,15.55)],galv,g,seg=32,caps=(False,False))
 turn('Tank vent',[(28.8,1.2),(30,1.2)],galv,g,seg=8,caps=(False,True))
 # main power transformer, 24 x 40 x 33: bund, tank, a radiator bank each side, conservator, three bushings
 g='MINI_XFMR';unit(g,24,40,33)
 bx('Transformer bund',(0,1.2,0),(24,2.4,33),base,g)
 bx('Transformer tank',(0,13.4,0),(13,22,19),tank,g,1,1)
 for sz in [-1,1]:bx('Transformer radiators',(0,12.4,sz*13),(11,17,5.6),galv,g,.5,1)
 turn('Transformer conservator',[(-9,2.6),(9,2.6)],galv,g,at=(-2.6,28.2,0),axis='z',seg=10)
 for z in [-5.5,0,5.5]:turn('Transformer bushing',[(24.4,1.7),(32,1.15),(39.8,.75)],case,g,at=(3.2,0,z),seg=6,caps=(False,True))
 # e-house (prefabricated switchgear building), 8 x 17 x 34: skid, enclosure, roof, two rooftop units, lit doors
 g='MINI_EHOUSE';unit(g,8,17,34)
 bx('E-house skid',(0,.7,0),(8,1.4,34),galv,g)
 bx('E-house enclosure',(0,7.9,0),(7.4,13,33.4),case,g,.5,1)
 bx('E-house roof',(0,14.9,0),(8,1,34),roof,g)
 for z in [-9,9]:
  bx('E-house rooftop unit',(0,16.2,z),(4.4,1.6,5.5),gear,g)
  bx('E-house door',(3.76,6,z+3),(.2,8,3.2),recess,g)
  bx('E-house door light',(3.8,10.8,z+3),(.25,.6,3.2),warm,g)
 # substation bus, 26 x 40 x 150: five gantry portals carrying three bus tubes on post insulators
 g='MINI_BUS';unit(g,26,40,150)
 for z in [-72,-36,0,36,72]:
  for sx in [-1,1]:bx('Bus gantry column',(sx*12,19,z),(1.8,38,1.8),galv,g)
  bx('Bus gantry beam',(0,38.9,z),(26,2.2,2.2),galv,g)
  for x in [-6.5,0,6.5]:bx('Bus post insulator',(x,34.1,z),(1.1,7.4,1.1),case,g)
 for x in [-6.5,0,6.5]:turn('Bus tube',[(-74,.8),(74,.8)],roof,g,at=(x,29.8,0),axis='z',seg=6)
 # chiller plant, 60 x 44 x 18: a hall with a louvre band on each long face and six chillers on its roof
 g='MINI_PLANT';unit(g,60,44,18)
 bx('Plant hall',(0,17,0),(60,34,18),case,g,1,1)
 for sz in [-1,1]:bx('Plant louvre band',(0,11,sz*9.05),(54,7,.4),recess,g)
 for i in range(6):
  bx('Plant chiller',(-25+i*10,38,0),(8,8,14),gear,g,.5,1)
  bx('Plant chiller fan deck',(-25+i*10,42.2,0),(6.4,.4,11.4),recess,g)
 # standby generator, 19.5 x 10.8 x 6.7: base tank, enclosure, radiator end, intake louvres, silencer and exhaust
 g='MINI_GENSET';unit(g,19.5,10.8,6.7)
 bx('Genset base tank',(0,.75,0),(19.5,1.5,6.7),galv,g)
 bx('Genset enclosure',(0,4.65,0),(18.9,6.3,6.3),tan,g,.3,1)
 bx('Genset radiator end',(9.5,4.65,0),(.15,4.8,5),recess,g)
 for sz in [-1,1]:bx('Genset intake louvre',(-4.8,4.8,sz*3.2),(5.6,3.2,.15),recess,g)
 turn('Genset silencer',[(-2.8,.95),(2.8,.95)],galv,g,at=(2.2,8.75,0),axis='x',seg=8)
 turn('Genset exhaust',[(8.4,.5),(10.8,.5)],galv,g,at=(6.3,0,0),seg=6,caps=(False,True))
 # fuel tank, 5.9 x 7.5 x 21: a horizontal dished-end tank on three saddles, manway and vent
 g='MINI_FUEL';unit(g,5.9,7.5,21)
 for z in [-7,0,7]:bx('Fuel tank saddle',(0,1.1,z),(5,2.2,1.1),base,g)
 turn('Fuel tank',[(-10.5,1.6),(-10.05,2.35),(-9.3,2.8),(9.3,2.8),(10.05,2.35),(10.5,1.6)],case,g,at=(0,4.4,0),axis='z',seg=12)
 turn('Fuel tank manway',[(6.9,.6),(7.5,.6)],galv,g,at=(0,0,-4.6),seg=6,caps=(False,True))
 turn('Fuel tank vent',[(6.9,.22),(7.5,.22)],galv,g,at=(0,0,5.4),seg=5,caps=(False,True))
 # battery container, 8.1 x 5.25 x 4.8: container on a base, door seams on one long face, cooling unit and vent on top
 g='MINI_BESS';unit(g,8.1,5.25,4.8)
 bx('Battery base',(0,.125,0),(7.9,.25,4.5),galv,g)
 bx('Battery container',(0,2.35,0),(8.1,4.2,4.8),case,g,.22,1)
 for x in [-2,2]:bx('Battery door seam',(x,2.35,2.41),(.12,3.4,.06),recess,g)
 bx('Battery cooling unit',(-2.8,4.85,0),(1.9,.8,3.4),gear,g)
 bx('Battery vent',(1.4,4.55,0),(3.6,.2,2.8),recess,g)
mini_campus()
# Bake modifiers, merge by semantic asset/material, then write reusable assets.
for o in list(S.objects):
 if o.type=='MESH':
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
  for m in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=m.name)
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
for parent in groups.values():
 batches={}
 for o in list(parent.children):batches.setdefault(o.data.materials[0].name,[]).append(o)
 for n,obs in batches.items():
  if len(obs)>1:
   bpy.ops.object.select_all(action='DESELECT')
   for o in obs:o.select_set(True)
   bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join()
  obs[0].name=parent.name+'__'+n
root=bpy.data.objects.new('IFX_ACROSS_INFRASTRUCTURE',None);S.collection.objects.link(root)
root['ifx']=json.dumps({'version':1,'authoredIn':'Blender','representative':True,'units':'exaggerated cartographic symbols','assets':names,'windBlades':3})
for g in groups.values():g.parent=root
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'across-infrastructure.blend'))
out=ROOT/'public/models/across-infrastructure.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_extras=True,export_yup=True)
print('ACROSS_ASSET',out.stat().st_size)
