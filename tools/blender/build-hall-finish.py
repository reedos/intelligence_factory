"""Hall architectural and cabinet finish, representative physical construction.
No added equipment, network ports or services. All dimensions in metres.
"""
import pathlib, bmesh
HERE=pathlib.Path(__file__).resolve().parent
exec((HERE/'build-campus-architecture.py').read_text().split('# Full opaque building envelope.')[0])
for g in list(groups.values()):bpy.data.objects.remove(g,do_unlink=True)
groups={}
for n in ['SERVICE_WALL','LUMINAIRE','NVL_FACE','H100_FACE','HALL_CDU','HALL_INROW','CDU_PORT','STORAGE_FACE','HALL_UNITSUB','PIPE_UNIT','PIPE_ELBOW','PIPE_FLANGE','BUTTERFLY_VALVE','PIPE_HANGER','FANWALL_CELL','TAPOFF','TAPOFF2','TAPOFF4','BUS_JOINT','HALL_ODF','HALL_ASD','SPRINKLER']:
 g=bpy.data.objects.new(n,None);S.collection.objects.link(g);groups[n]=g
ceramic=mat('Soft satin architectural panel',(.30,.38,.43),.25,.45)
alloy=mat('Anodized champagne edge',(.31,.29,.23),.8,.3)
graphite=mat('Precision folded graphite',(.028,.045,.06),.48,.4)
steel=mat('Satin cabinet hardware',(.32,.4,.46),.7,.33)
fixture=mat('Recessed neutral diffuser',(.73,.81,.88),.05,.4,.7)
walllight=mat('Warm indirect architectural light',(.85,.66,.44),.05,.4,.65)
g='SERVICE_WALL'
box('Full insulated service wall',(0,3.75,0),(60.6,7.5,.3),graphite,g,.025)
box('Continuous plinth',(0,.21,.18),(60.6,.42,.17),steel,g,.028)
for i in range(20):
 x=-28.5+i*3
 box('Lower removable wall panel',(x,1.58,.18),(2.85,2.62,.11),ceramic,g,.026)
 # High acoustic cassette remains above the floor service equipment.
 box('Recessed upper wall cassette',(x,5.11,.21),(2.76,4.0,.13),graphite,g,.032)
 for j in range(7):box('Vertical acoustic folded fin',(x-1.16+j*.386,5.1,.36),(.075,3.62,.27),steel,g,.018).modifiers['Manufactured edge radii'].segments=1
 box('Upper reveal',(x,7.08,.23),(2.87,.045,.16),alloy,g,.01)
for x in [-30+i*6 for i in range(11)]:
 # End at the crown underside (7.37m), below the wall's 7.50m top.
 # The former pier tops coincided with the wall top and flickered in cutaway views.
 box('Backwall structural pier',(x,3.785,.28),(.22,7.17,.5),ceramic,g,.034)
box('Folded wall crown',(0,7.45,.42),(60.6,.16,1.03),ceramic,g,.03)
# Continuous folded cove soffit under the crown (replaces 11 cantilevered brackets that read as
# cameras on stalks); a linear warm LED line runs in its underside. Representative finish.
box('Cove soffit fascia',(0,7.22,.9),(60.6,.3,.05),ceramic,g,.012)
box('Cove soffit underside',(0,7.085,.66),(60.6,.03,.48),ceramic,g,.008)
box('Cove linear LED line',(0,7.066,.78),(60.2,.008,.05),walllight,g,0)
# Fixture housing replaces a fullbright plane; only the underside emits.
g='LUMINAIRE'
box('Folded luminaire housing',(0,0,0),(1.3,.075,.19),graphite,g,.028)
box('Anodized luminaire cap',(0,.027,0),(1.28,.026,.175),steel,g,.017)
box('Recessed opal diffuser',(0,-.038,0),(1.16,.012,.09),fixture,g,.005)
for x in [-.51,.51]:box('Luminaire suspension boss',(x,.058,0),(.07,.065,.055),steel,g,.01)
def cyl(n,p,r,h,m,g,axis='y',v=20,r2=None):
 # Viewer-space cylinder: axis 'y' is up, 'x' across, 'z' toward the viewer.
 if r2 is None:bpy.ops.mesh.primitive_cylinder_add(vertices=v,radius=r,depth=h,location=pt(p))
 else:bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r2,depth=h,location=pt(p))
 o=bpy.context.object;o.name=n
 if axis=='x':o.rotation_euler=(0,math.pi/2,0)
 elif axis=='z':o.rotation_euler=(math.pi/2,0,0)
 o.parent=groups[g];o.data.materials.append(m)
 bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
 return o
# ---- CDU / in-row cooler: representative cabinet, 0.8 m row slot x 1.2 m deep x 2.3 m ----
# The 0.8 m slot fits the 1.5 MW class (CoolIT CHx1500: 750 mm wide x 1,200 mm deep); some units are wider (Vertiv
# CoolChip CDU 1350: 900 mm; CDU 2300: 1200 x 1200 x 2400 mm). The cabinet is labelled representative. Door, HMI, louvre and port
# positions are not published and are representative.
powder=mat('RAL 9003-like white powder coat',(.66,.68,.68),0,.45)
powderDark=mat('Graphite powder coat',(.05,.058,.066),.1,.5)
hmi=mat('CDU touchscreen HMI',(.03,.16,.36),.05,.25,1.1)
uiCyan=mat('HMI status bars cyan',(.25,.78,1.0),0,.4,2.4)
uiGreen=mat('HMI status bars green',(.3,.95,.5),0,.4,2.4)
brushed=mat('Brushed stainless handle',(.62,.64,.66),.9,.28)
def cdu(g,body,full_louvre):
 box('Recessed plinth',(0,.044,0),(.72,.088,1.1),graphite,g,.006)
 box('Painted cabinet body',(0,1.18,0),(.76,2.18,1.15),body,g,.018)
 box('Door-frame shadow recess',(0,1.18,.573),(.72,2.1,.01),powderDark,g,0)
 for sx in [-1,1]:
  x=sx*.181
  box('Front door leaf',(x,1.18,.587),(.352,2.06,.012),body,g,.004)
  y0,y1=(.24,2.02) if full_louvre else (.24,1.08)
  # (recess plates on the leaf and the body, louvres on the recess, seams on the side: each stood 2 to 3 mm off its
  # surface until 12/03/2026)
  box('Louvre recess',(x,(y0+y1)/2,.5945),(.3,y1-y0,.003),powderDark,g,0)
  n=int((y1-y0)/.056)
  for i in range(n):box('Formed door louvre',(x,y0+.03+i*.056,.600),(.29,.02,.008),body,g,0)
  # rear service door: full-height louvres onto the hot aisle
  box('Rear louvre recess',(x,1.13,-.5765),(.3,1.8,.003),powderDark,g,0)
  for i in range(30):box('Rear door louvre',(x,.26+i*.06,-.582),(.29,.022,.008),body,g,0)
  box('Side panel seam',(sx*.3812,1.18,.18),(.003,2.08,.006),powderDark,g,0)
  box('Side panel seam',(sx*.3812,1.18,-.2),(.003,2.08,.006),powderDark,g,0)
 box('Centre astragal',(0,1.18,.595),(.018,2.02,.01),powderDark,g,0)
 # HMI at ~1.5 m on the right leaf
 box('HMI bezel',(.181,1.53,.603),(.25,.17,.012),powderDark,g,.004)
 box('HMI screen',(.181,1.53,.6105),(.215,.13,.002),hmi,g,0)
 box('HMI flow bar',(.15,1.565,.613),(.1,.012,.002),uiCyan,g,0)
 box('HMI temperature bar',(.13,1.54,.613),(.06,.012,.002),uiGreen,g,0)
 box('HMI pump bar',(.2,1.51,.613),(.13,.008,.002),uiCyan,g,0)
 # handle and keyed latch beside the astragal
 box('Door handle',(.05,1.1,.607),(.022,.24,.018),brushed,g,.004)
 for y in [.99,1.21]:box('Handle standoff',(.05,y,.597),(.018,.02,.012),brushed,g,0)
 cyl('Keyed latch',(.05,.94,.597),.012,.012,brushed,g,'z',12)
 box('Nameplate',(-.181,1.82,.5965),(.15,.045,.003),brushed,g,0)
 box('Status lamp',(-.3,2.1,.597),(.014,.014,.004),uiGreen,g,0)
 box('Roof service plate',(0,2.2825,0),(.62,.021,.95),powderDark,g,.004)
 # Hinges on the front leaves' outer edges and the rear door's, and quarter-turn fasteners at the corners of the three
 # side panels a side (12/04/2026, after the Unreal build's cdu_hd_detail.py: the sides were flat panels with ruled seams).
 for sx in [-1,1]:
  for y in [.42,1.18,1.94]:
   cyl('Door hinge',(sx*.365,y,.584),.008,.09,brushed,g,'y',8)
   cyl('Rear door hinge',(sx*.365,y,-.577),.008,.09,brushed,g,'y',8)
  for z0,z1 in [(-.56,-.215),(-.185,.165),(.195,.56)]:
   for z in [z0+.03,z1-.03]:
    for y in [.2,2.16]:cyl('Side panel fastener',(sx*.3815,y,z),.008,.004,brushed,g,'x',8)
cdu('HALL_CDU',powder,False)
# ---- In-row cooler (the DGX H100 hall; hall-slice.js H100_SLICE, 10/31/2026): Delta RowCool CW-95, 600 x 1,090 x 2,000 mm
# (references/hall-layout.json `inrow`). A perforated front door over its fans, a touchscreen near the top, a perforated rear
# door onto the hot aisle, a plinth, and a filler panel from its 2.0 m top to the racks' 2.3 m that closes the contained aisle
# and takes the chilled-water ports. Door, display, perforation and filler details are representative.
import json
HL=json.loads((HERE/'references'/'hall-layout.json').read_text())
def inrow(g,body):
 IR=HL['inrow'];W,D,Hh,T=IR['w'],IR['d'],IR['h'],IR['top']
 box('Recessed plinth',(0,.044,0),(W-.04,.088,D-.06),graphite,g,.006)
 box('Painted cabinet body',(0,(.088+Hh)/2,0),(W-.02,Hh-.088,D-.02),body,g,.014)
 n=int((Hh-.5)/.05)
 for sz in [1,-1]:
  box('Door-frame shadow recess',(0,(.1+Hh)/2,sz*(D/2-.005)),(W-.06,Hh-.16,.01),powderDark,g,0)
  box('Perforated door leaf',(0,(.1+Hh)/2,sz*(D/2+.002)),(W-.07,Hh-.18,.012),body,g,.004)
  for i in range(n):box('Door perforation row',(0,.26+i*.05,sz*(D/2+.009)),(W-.14,.018,.004),powderDark,g,0)
 box('HMI bezel',(0,Hh-.17,D/2+.012),(.2,.13,.01),powderDark,g,.004)
 box('HMI screen',(0,Hh-.17,D/2+.0175),(.17,.1,.002),hmi,g,0)
 box('HMI flow bar',(-.03,Hh-.15,D/2+.019),(.08,.01,.002),uiCyan,g,0)
 box('HMI temperature bar',(-.04,Hh-.175,D/2+.019),(.06,.01,.002),uiGreen,g,0)
 box('Door handle',(W/2-.07,1.0,D/2+.016),(.018,.2,.016),brushed,g,.004)
 box('Nameplate',(0,Hh-.27,D/2+.0135),(.12,.035,.003),brushed,g,0)
 box('Containment filler panel',(0,(Hh+T)/2,0),(W-.02,T-Hh,D-.02),powderDark,g,.006)
 for sz in [-1,1]:box('Filler panel seam',(0,Hh+.005,sz*(D/2-.006)),(W-.03,.008,.006),graphite,g,0)
inrow('HALL_INROW',powderDark)
# One roof port at facility-pipe size (0.07 m pipe radius); secondary ports reuse it at half scale.
g='CDU_PORT'
valve=mat('Painted ductile-iron valve body',(.11,.13,.15),.35,.45)
lever=mat('Safety-yellow valve lever grip',(.78,.55,.05),0,.55)
cyl('Roof boss',(0,0,0),.13,.03,graphite,g,'y',24)
cyl('Weld-neck flange',(0,.045,0),.115,.03,steel,g,'y',24)
cyl('Ball-valve body',(0,.13,0),.1,.13,valve,g,'y',24)
cyl('Upper flange',(0,.21,0),.115,.03,steel,g,'y',24)
cyl('Valve stem',(0,.13,.12),.018,.07,steel,g,'z',10)
box('Lever',(0,.13,.26),(.03,.018,.22),steel,g,0)
box('Lever grip',(0,.13,.33),(.036,.026,.09),lever,g,.004)
# ---- Secondary unit substation, close-coupled (Eaton design guide: enclosed primary equipment,
# transformer, enclosed secondary equipment). Liquid-filled tank with four radiator banks (a 2500 kVA
# example lists "4 radiators and 1 liquid level indicator"). Origin = site slab top under the tank
# centre; the 6 x 6 m pad top is at y .3. Dimensions, door, gauge and support positions representative.
g='HALL_UNITSUB'
ansi=mat('ANSI 61 grey enamel',(.27,.30,.31),.2,.5)
ansiDark=mat('ANSI 61 grey, shaded seams',(.12,.135,.14),.2,.55)
glassDark=mat('Viewing window, smoked',(.02,.03,.035),.3,.12)
copperM=mat('Bare copper ground',(.55,.27,.13),1,.35)
greenLead=mat('Green ground lead jacket',(.05,.28,.09),0,.6)
dial=mat('Gauge dial face',(.8,.8,.76),0,.4)
unistrut=mat('Galvanised strut',(.42,.44,.45),.85,.45)
P=.3
box('Oil containment curb',(0,P+.077,-2.8),(5.6,.15,.12),ansiDark,g,.01)
box('Oil containment curb',(0,P+.077,2.8),(5.6,.15,.12),ansiDark,g,.01)
box('Oil containment curb',(-2.8,P+.077,0),(.12,.15,5.48),ansiDark,g,.01)
box('Oil containment curb',(2.8,P+.077,0),(.12,.15,5.48),ansiDark,g,.01)
box('Base skid',(0,P+.052,0),(2.3,.1,2.1),ansiDark,g,.01)
box('Liquid-filled tank',(0,P+.1+1.1,0),(2.2,2.2,2.0),ansi,g,.03)
box('Welded cover',(0,P+2.327,0),(2.3,.05,2.1),ansi,g,.012)
for sx in [-1,1]:
 for sz in [-1,1]:box('Lifting lug',(sx*1.02,P+2.43,sz*.93),(.03,.16,.12),ansi,g,.008)
# four radiator banks, two per side, each fourteen pressed-steel panels on top/bottom headers
for sz in [-1,1]:
 for bx in [-.55,.55]:
  for i in range(14):box('Radiator panel',(bx-.39+i*.06,P+1.3,sz*(1.0+.3)),(.022,1.5,.52),ansi,g,0)
  for y in [P+.62,P+1.98]:
   cyl('Radiator header',(bx,y,sz*1.12),.05,.86,ansi,g,'x',12)
   cyl('Radiator header stub',(bx,y,sz*1.05),.045,.12,ansi,g,'z',12)
# gauges and drain between the +z radiator banks
cyl('Liquid-level gauge body',(0,P+2.0,1.035),.065,.05,ansiDark,g,'z',20)
cyl('Liquid-level gauge dial',(0,P+2.0,1.066),.055,.006,dial,g,'z',20)
cyl('Pressure-vacuum gauge body',(0,P+1.72,1.035),.055,.05,ansiDark,g,'z',20)
cyl('Pressure-vacuum gauge dial',(0,P+1.72,1.066),.046,.006,dial,g,'z',20)
box('Nameplate',(0,P+1.35,1.005),(.2,.13,.006),steel,g,0)
cyl('Drain valve',(0,P+.38,1.065),.035,.12,steel,g,'z',12)
box('Drain valve handle',(0,P+.38,1.13),(.12,.02,.02),ansiDark,g,0)
# enclosed primary: MV load-break switch cabinet on the -x end, cable in from below
box('Primary air-terminal cabinet',(-1.59,P+.1+1.075,0),(1.0,2.15,1.8),ansi,g,.02)
box('Primary door',(-2.098,P+1.2,0),(.012,1.9,1.5),ansi,g,.004)
box('Door viewing window',(-2.108,P+1.55,.1),(.004,.3,.42),glassDark,g,0)
box('Door handle',(-2.116,P+1.1,-.6),(.02,.24,.035),steel,g,.004)
for z in [-.5,.5]:box('Door hinge',(-2.11,P+z*1.2+1.2,.76),(.03,.12,.04),ansiDark,g,0)
cyl('MV conduit stub',(-2.35,P-.05+.42,.4),.075,.84,ansiDark,g,'y',16)
cyl('MV conduit elbow entry',(-2.2,P+.8,.4),.075,.3,ansiDark,g,'x',16)
# enclosed secondary throat on +x, flanged to the bus duct at its outer face
box('Secondary throat',(1.4,P+1.6+.45,0),(.62,.9,1.4),ansi,g,.02)
box('Throat flange',(1.72,P+1.95,0),(.04,.66,.76),ansiDark,g,.005)
# (the bus duct, its strut supports and the wall sleeve are drawn by hall.js: the twelve units stand at two
# distances from the wall since the 10/30/2026 hardware audit)
# ground pads with a green lead to the pad
for sx in [-1,1]:
 box('Tank ground pad',(sx*.9,P+.3,1.008),(.1,.08,.01),copperM,g,0)
 cyl('Ground lead',(sx*.9,P+.132,1.03),.012,.26,greenLead,g,'y',8)
# ---- Facility pipework modules, unit pipe radius 1 (the viewer scales each instance by the real radius
# and recolours the pipe body to the legend's supply/return colour). Representative fittings.
pipeBody=mat('Painted pipe body (recoloured in viewer)',(.3,.3,.3),.1,.42)
g='PIPE_UNIT'
cyl('Straight pipe, unit length along x',(0,0,0),1,1,pipeBody,g,'x',32)
g='PIPE_ELBOW'
def elbow(n,m,g,R=3.0,a=16,b=32):
 # quarter torus, tube radius 1, bend radius R: enters along +x at (0,-R,0), leaves along +y at (R,0,0)
 v=[];f=[]
 for i in range(a+1):
  t=math.radians(-90+90*i/a);c=(R*math.cos(t),R*math.sin(t));n1=(math.cos(t),math.sin(t))
  for j in range(b):
   p_=2*math.pi*j/b
   v.append((c[0]+math.cos(p_)*n1[0],c[1]+math.cos(p_)*n1[1],math.sin(p_)))
 for i in range(a):
  for j in range(b):f.append((i*b+j,i*b+(j+1)%b,(i+1)*b+(j+1)%b,(i+1)*b+j))
 o=mesh(n,v,f,m,g)
 for poly in o.data.polygons:poly.use_smooth=True
 return o
elbow('Long-radius 90 degree elbow',pipeBody,g)
g='PIPE_FLANGE'
cyl('Weld-neck flange pair',(0,0,0),1.5,.34,steel,g,'x',32)
cyl('Weld-neck hub',(.25,0,0),1.18,.18,steel,g,'x',32)
cyl('Weld-neck hub',(-.25,0,0),1.18,.18,steel,g,'x',32)
for k in range(8):
 a_=2*math.pi*k/8;cyl('Flange bolt',(0,1.3*math.cos(a_),1.3*math.sin(a_)),.09,.5,steel,g,'x',8)
g='BUTTERFLY_VALVE'
valveBody=mat('Butterfly valve body, epoxy grey',(.16,.18,.2),.3,.45)
wheel=mat('Handwheel, safety red',(.55,.05,.04),.1,.45)
cyl('Wafer valve body',(0,0,0),1.45,.7,valveBody,g,'x',32)
box('Gear operator neck',(0,1.9,0),(.5,1.0,.5),valveBody,g,.04)
box('Gear operator',(0,2.65,0),(.9,.7,.9),valveBody,g,.06)
cyl('Handwheel stem',(0,2.65,.75),.12,.7,steel,g,'z',12)
bpy.ops.mesh.primitive_torus_add(major_radius=.85,minor_radius=.09,major_segments=32,minor_segments=8,location=pt((0,2.65,1.12)),rotation=(math.pi/2,0,0))
o=bpy.context.object;o.name='Handwheel rim';o.parent=groups[g];o.data.materials.append(wheel);bpy.ops.object.shade_smooth()
for k in range(4):
 a_=math.pi*k/4;beam('Handwheel spoke',(-.8*math.cos(a_),2.65-.8*math.sin(a_),1.12),(.8*math.cos(a_),2.65+.8*math.sin(a_),1.12),.08,.08,wheel,g)
g='PIPE_HANGER'
# clevis hanger band around a unit pipe, rod socket on top (the rod is drawn to the right length in the viewer)
bpy.ops.mesh.primitive_torus_add(major_radius=1.1,minor_radius=.1,major_segments=32,minor_segments=8,location=(0,0,0),rotation=(0,math.pi/2,0))
o=bpy.context.object;o.name='Clevis band';o.parent=groups[g];o.data.materials.append(unistrut);bpy.ops.object.shade_smooth()
box('Clevis yoke',(0,1.3,0),(.14,.4,.5),unistrut,g,.02)
# Budget (56 cells): bellmouth and guard rings carry just enough segments to read round at hotspot range.
# ---- Fan-wall cell: one 1.8 m x 1.4 m bay of a fan array, front face at z=0 facing +z (the viewer
# turns it to face the room). Folded galvanised frame, spun inlet bellmouth, finger guard and motor
# hub; the rotor is instanced separately and spins. Cell size and count are representative.
g='FANWALL_CELL'
galv=mat('Galvanised fan-cell frame',(.36,.38,.4),.9,.45)
cellBack=mat('Fan cell plenum, dark',(.02,.024,.028),.3,.7)
guardM=mat('Finger guard wire, black',(.03,.03,.032),.6,.45)
for sx in [-1,1]:box('Cell stile',(sx*.868,0,-.24),(.044,1.37,.48),galv,g,.008)
for sy in [-1,1]:box('Cell rail',(0,sy*.664,-.242),(1.69,.04,.476),galv,g,.008)
box('Cell face plate',(0,0,-.014),(1.69,1.288,.012),galv,g,0)
box('Plenum back',(0,0,-.455),(1.69,1.288,.02),cellBack,g,0)
bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=.58,radius2=.64,depth=.3,end_fill_type='NOTHING',location=pt((0,0,-.14)),rotation=(math.pi/2,0,0))
o=bpy.context.object;o.name='Spun inlet bellmouth';o.parent=groups[g];o.data.materials.append(galv);bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_torus_add(major_radius=.64,minor_radius=.022,major_segments=32,minor_segments=4,location=pt((0,0,.008)),rotation=(math.pi/2,0,0))
o=bpy.context.object;o.name='Bellmouth rolled lip';o.parent=groups[g];o.data.materials.append(galv);bpy.ops.object.shade_smooth()
cyl('Motor hub',(0,0,-.16),.15,.2,cellBack,g,'z',20)
for r_ in [.34,.6]:
 bpy.ops.mesh.primitive_torus_add(major_radius=r_,minor_radius=.007,major_segments=28,minor_segments=3,location=pt((0,0,.22)),rotation=(math.pi/2,0,0))
 o=bpy.context.object;o.name='Finger guard ring';o.parent=groups[g];o.data.materials.append(guardM)
for k in range(8):
 a_=math.pi*k/8;beam('Finger guard wire',(-.6*math.cos(a_),-.6*math.sin(a_),.22),(.6*math.cos(a_),.6*math.sin(a_),.22),.012,.012,guardM,g)
for k in range(4):
 a_=math.pi/4+math.pi*k/2;beam('Guard standoff',(.6*math.cos(a_),.6*math.sin(a_),.22),(.66*math.cos(a_),.66*math.sin(a_),0),.014,.014,guardM,g)
cyl('Guard centre boss',(0,0,.22),.07,.02,guardM,g,'z',16)
# ---- Busway plug-in tap-off units, origin at the busway underside (top centre of the unit), hanging down: grey steel
# enclosure, breaker-handle windows, stab collar into the busway, cord grips at the bottom, a status LED and a thin
# voltage label band (the viewer tints the band). TAPOFF has one cord grip; TAPOFF2 and TAPOFF4 carry two and four
# circuits, one whip per rack power shelf (BizLink GB-NVL72 60 A whip, 10/30/2026 hardware audit). Representative.
tapGrey=mat('Tap-off enclosure, light grey paint',(.42,.45,.47),.35,.45)
band=mat('Voltage label band',(.9,.5,.2),0,.5,1.2)
led=mat('Tap-off status LED',(.3,1,.5),0,.4,4)
def tapoff(g,n):
 W=.30 if n==1 else .14+.08*n
 box('Stab collar',(0,-.012,0),(.12 if n==1 else W-.1,.024,.1),graphite,g,.004)
 box('Tap-off enclosure',(0,-.125,0),(W,.2,.15),tapGrey,g,.012)
 xs=[-.05] if n==1 else [(k-(n-1)/2)*.08 for k in range(n)]
 for x in xs:
  box('Breaker window',(x,-.11,.0765),(.06 if n>1 else .09,.07,.004),graphite,g,.002)
  box('Breaker handle',(x,-.11,.081),(.018,.04,.008),steel,g,.002)
 box('Voltage label band',(0,-.2,.0768),(W-.02,.022,.004),band,g,0)
 box('Status LED',(W/2-.04,-.08,.0768),(.012,.012,.004),led,g,0)
 for x in ([0] if n==1 else xs):cyl('Cord grip',(x,-.245,0),.026 if n>1 else .03,.04,graphite,g,'y',16)
tapoff('TAPOFF',1);tapoff('TAPOFF2',2);tapoff('TAPOFF4',4)
# ---- Busway joint pack cover: a slightly larger sleeve with bolt heads, centred on a joint.
g='BUS_JOINT'
box('Joint pack cover',(0,0,0),(.16,.25,.21),steel,g,.01)
for dy in [-.07,.07]:
 for dx in [-.045,.045]:cyl('Joint bolt head',(dx,dy,.108),.012,.01,graphite,g,'z',8)
# ---- Fibre distribution frame bay, 0.88 m pitch, front face toward +z, origin on the floor at the
# bay centre. Open 0.58 m frame of 1U high-density housings (MPO cassette fronts), 0.15 m vertical
# managers with finger ducts and slack spools, a top entry trough, and jumpers draping into the
# managers. Housing density follows the card (144 fibres per 1U); layout and drape representative.
g='HALL_ODF'
frameBlack=mat('ODF frame, black powder coat',(.02,.022,.025),.3,.55)
housingM=mat('ODF 1U housing, dark grey',(.06,.065,.07),.4,.45)
aqua=mat('MPO adapter, aqua',(.05,.45,.5),.1,.4)
jumperY=mat('Single-mode jumper, yellow',(.75,.55,.05),0,.5)
box('Plinth',(0,.05,0),(.86,.1,.58),frameBlack,g,.006)
for sx in [-1,1]:
 box('Frame upright',(sx*.3,1.15,.12),(.035,2.1,.06),frameBlack,g,.004)
 box('Manager back',(sx*.37,1.15,-.05),(.12,2.1,.02),frameBlack,g,0)
 box('Manager side',(sx*.435,1.15,.1),(.012,2.1,.3),frameBlack,g,0)
 for i in range(40):
  y=.18+i*.05
  box('Finger duct',(sx*.335,y,.225),(.012,.016,.07),frameBlack,g,0)
  box('Finger duct',(sx*.405,y,.225),(.012,.016,.07),frameBlack,g,0)
 for i in range(6):
  cyl('Slack spool',(sx*.37,.35+i*.32,.03),.045,.1,frameBlack,g,'z',14)
box('Top cap',(0,2.215,.05),(.86,.03,.5),frameBlack,g,.006)
box('Entry trough floor',(0,2.25,.05),(.6,.012,.3),frameBlack,g,0)
for sz in [-1,1]:box('Entry trough wall',(0,2.3,.05+sz*.15),(.6,.1,.012),frameBlack,g,0)
for i in range(38):
 y=.2+i*.0508
 box('1U fibre housing',(0,y,.12),(.56,.044,.3),housingM,g,.003)
 for c in range(8):box('MPO cassette adapter',(-.2+c*.057,y,.2745),(.04,.022,.012),aqua,g,0)
 # the adapter's back face (Blender +y is the script's -z) sits on the housing front, never seen: drop it
 for o in [o for o in groups[g].children if o.name.startswith('MPO cassette adapter') and o.type=='MESH' and not o.get('trimmed')]:
  bm_=bmesh.new();bm_.from_mesh(o.data);bmesh.ops.delete(bm_,geom=[max(bm_.faces,key=lambda f:f.calc_center_median().y)],context='FACES');bm_.to_mesh(o.data);bm_.free();o['trimmed']=1
def jumper(pts,m=jumperY,r=.0035):
 cd=bpy.data.curves.new('Patch jumper','CURVE');cd.dimensions='3D';cd.bevel_depth=r;cd.bevel_resolution=0;cd.resolution_u=4
 sp=cd.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
 for bp,p in zip(sp.bezier_points,pts):bp.co=pt(p);bp.handle_left_type=bp.handle_right_type='AUTO'
 o=bpy.data.objects.new('Patch jumper',cd);S.collection.objects.link(o);o.parent=groups[g];cd.materials.append(m)
 return o
import random
rnd=random.Random(7)
for i in range(14):
 y=.3+rnd.random()*1.7;x=-.2+rnd.random()*.4;side=-1 if x<0 else 1;sag=.12+rnd.random()*.2
 jumper([(x,y,.28),(x+side*.04,y-sag*.6,.31),(side*.25,y-sag,.27),(side*.37,y-sag+.05,.2)])
# ---- Aspirating smoke detector, representative (no product geometry published in the cited sources).
# Origin at the back centre, front toward +z: white enclosure, rounded front cover, bar-graph window,
# alarm/fault/power LEDs, a top inlet manifold where the red sampling pipe enters, a bottom exhaust.
g='HALL_ASD'
asdWhite=mat('Detector enclosure, white ABS',(.72,.73,.72),0,.4)
asdGrey=mat('Detector cover trim, light grey',(.45,.47,.48),0,.45)
win=mat('Detector display window',(.01,.015,.02),.2,.1)
barG=mat('Bar graph, green',(.3,1,.45),0,.4,3)
barA=mat('Bar graph, amber',(1,.62,.15),0,.4,3)
ledR=mat('Alarm LED, red',(1,.12,.1),0,.4,4)
pipeR=mat('Sampling pipe, red ABS',(.55,.06,.07),0,.45)
box('Wall base plate',(0,0,.012),(.36,.46,.024),asdGrey,g,.004)
box('Detector body',(0,0,.07),(.34,.44,.1),asdWhite,g,.02)
box('Front cover',(0,-.01,.126),(.3,.36,.016),asdWhite,g,.02)
box('Display window',(0,.07,.1355),(.2,.1,.004),win,g,.003)
for i in range(10):box('Bar graph segment',(-.085+i*.019,.07,.138),(.014,.03+i*.004,.002),barG if i<7 else barA,g,0)
for i,(m_,x) in enumerate([(ledR,-.08),(barA,-.03),(barG,.02)]):cyl('Status LED',(x,-.03,.136),.008,.004,m_,g,'z',12)
box('Button panel',(0,-.11,.135),(.16,.05,.004),asdGrey,g,.002)
cyl('Inlet manifold',(0,.25,.07),.03,.06,asdGrey,g,'y',16)
cyl('Sampling pipe gland',(0,.29,.07),.026,.03,pipeR,g,'y',16)
cyl('Exhaust port',(.08,-.245,.07),.018,.05,asdGrey,g,'y',12)
# ---- Pendent sprinkler head, origin at the branch-drop end, hanging down: body, frame arms, red
# 68 C glass bulb and deflector. Representative.
g='SPRINKLER'
brass=mat('Sprinkler brass body',(.55,.42,.2),1,.35)
bulb=mat('Glass bulb, red fluid',(.8,.05,.05),0,.1,.6)
cyl('Threaded body',(0,-.012,0),.011,.024,brass,g,'y',10)
for sx in [-1,1]:box('Frame arm',(sx*.009,-.038,0),(.004,.03,.006),brass,g,0)
cyl('Glass bulb',(0,-.036,0),.004,.022,bulb,g,'y',8)
cyl('Deflector',(0,-.056,0),.022,.003,brass,g,'y',16)
# Face relief follows the rack level's elevation. Nothing here is typed: rows, pitch and the DGX H100 bezel record come from
# references/hall-layout.json, which export-native-reference.mjs --hall writes from nvl72-layout.js and dgx-h100-layout.js
# (the same records rack.js and hall.js build from; hall-rack-face.test.ts keeps the file and this GLB in step).
# Cabinet envelope .58 wide (.78 for the DGX H100's 800 mm cabinet) x2.3 high, front z=.6, on which the face texture plane
# stands at z=.632. HL is loaded with the in-row cooler above.
FACE_Z=.632
def drawer(g,y,pitch,pull=False):
 box('Recessed service drawer',(0,y,.615),(.468,pitch-.008,.022),graphite,g,.007)
 box('Drawer upper rolled edge',(0,y+pitch/2-.006,.631),(.472,.011,.018),steel,g,.004)
 if pull:
  for x in [-.211,.211]:box('Captive service pull',(x,y,.65),(.018,max(.018,pitch-.018),.035),alloy,g,.006)
g='NVL_FACE'
# The rack level's rows, bottom up (nvl72-layout.js LAYOUT): 8 power shelves, 18 compute, 9 switch, 2 management.
nvl_rows=HL['nvl']['rows']
for r in nvl_rows:
 drawer(g,r['y'],HL['nvl']['pitch'],r['kind'] in HL['nvl']['pulledKinds'])
counts={}
for r in nvl_rows:counts[r['kind']]=counts.get(r['kind'],0)+1
groups[g]['ifxDrawerCounts']=';'.join('%d %s'%(counts[k],k) for k in ['compute','switch','power','management'])+';%d total'%len(nvl_rows)
g='H100_FACE'
# The DGX H100 rack's four closed 8U chassis (dgx-h100-layout.js DGX_RACK, after NVIDIA's "With a Bezel" figure): the painted
# mounting ears, the foam bezel's rolled lips and the smooth logo strip at its left. No handles on the face. The foam, the
# blanking, the switch and the right ear's controls are the face texture (hall-rack-face.js paintH100Face); the screws and
# buttons are too small to carry here (this relief repeats on every H100 rack in the hall).
H=HL['h100']
tan=mat('DGX bezel ears, painted tan',tuple((c/255)**2.2 for c in H['ears']['rgb']),.35,.46)
strip=mat('DGX bezel logo strip',tuple((c/255)**2.2 for c in H['logo']['rgb']),.3,.4)
for y in H['serverY']:
 for x in H['ears']['x']:box('DGX mounting ear',(x,y,FACE_Z+.0065),(H['ears']['w'],H['ears']['h'],.007),tan,g,.002)
 for sgn in [-1,1]:box('DGX bezel rolled lip',(0,y+sgn*(H['bezel']['h']/2+.0015),FACE_Z+.0035),(H['bezel']['w'],.004,.005),tan,g,.002)
 lg=H['logo'];box('DGX logo strip',(lg['x'],y,FACE_Z+.003),(lg['w'],lg['h'],.004),strip,g,.002)
groups[g]['ifxFace']='%d servers;%d fans each;U%s'%(H['servers'],H['fans'],',U'.join(str(u) for u in H['units']))
g='STORAGE_FACE'
# Twelve 4U drive shelves, matching the storage face texture rows top-down (face spans y .05-2.25).
# Representative JBOD-style bezels: a rolled top lip and two bezel ears per shelf, no bay count claimed.
for i in range(12):
 top=2.25-i*2.2/12
 box('Drive shelf rolled lip',(0,top-.006,.613),(.47,.008,.014),steel,g,.002)
 for x in [-.229,.229]:box('Drive shelf bezel ear',(x,top-2.2/24,.618),(.016,.15,.024),alloy,g,.004)
# The center of every face remains open to retain original status/vent graphics.
# The native graphics will be relocated a few millimetres beyond the relief base.
for o in list(S.objects):
 if o.type=='CURVE':
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
for o in list(S.objects):
 if o.type!='MESH':continue
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 for mod in list(o.modifiers):
  parent=o.parent.name if o.parent else ''
  # Budget: rack-face relief repeats 192x and is sub-centimetre, so its drawers carry no bevel
  # geometry at all (the canvas texture carries the edge detail); small repeated fittings get one segment.
  if parent in ['NVL_FACE','H100_FACE'] and mod.type in ['BEVEL','WEIGHTED_NORMAL']:
   o.modifiers.remove(mod);continue
  if parent in ['STORAGE_FACE','FANWALL_CELL','TAPOFF','TAPOFF2','TAPOFF4','BUS_JOINT','CDU_PORT','BUTTERFLY_VALVE','PIPE_FLANGE','PIPE_HANGER','HALL_ODF','HALL_CDU','HALL_INROW','HALL_ASD','SPRINKLER'] and mod.type=='BEVEL':mod.segments=1
  bpy.ops.object.modifier_apply(modifier=mod.name)
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
for g in groups.values():
 for material in list(bpy.data.materials):
  obs=[o for o in g.children if o.type=='MESH' and o.data.materials and o.data.materials[0]==material]
  if len(obs)>1:
   bpy.ops.object.select_all(action='DESELECT')
   for o in obs:o.select_set(True)
   bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();obs[0].name=g.name+' '+material.name
root=bpy.data.objects.new('IFX_HALL_FINISH',None);S.collection.objects.link(root)
root['representative']=True;root['purpose']='Physical architectural finish, existing cabinet face relief and a representative CDU/in-row cabinet with roof valve ports; no added equipment or services.'
for g in groups.values():g.parent=root
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'hall-finish.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/hall-finish.glb'),export_format='GLB',export_yup=True,export_extras=True)
