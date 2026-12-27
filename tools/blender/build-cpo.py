"""Representative CPO mechanics, aligned to the existing cm-scale technical diagram.
Run: blender --background --python tools/blender/build-cpo.py
(needs node/npx: the export is quantized with @gltf-transform/cli, fetched by npx
 on first use. The script checks for npx before building and stops with a clear
 message if it is missing; IFX_SKIP_QUANTIZE=1 exports unquantized instead.)
Reference: NVIDIA's public Quantum-X Photonics package imagery (its developer blog's package photo and its Hot
Chips 2025 slides 13-14) and Broadcom's Hot Chips 2024 TH5-Bailly slides (7, 12, 13); not a production CAD model.
Hardware audit fixes, 10/30/2026 (research/hardware-audit-fixes-2026-10-30-cpo.md): the six subassemblies in NVIDIA's
pinwheel against the switch chip's substrate, each about one die width long on its own socket interposer (no shared
silicon interposer); engines about half their old size, fibers surface-coupled through micro-lenses on top of each
photonic die; OSFP-size external laser sources; Broadcom-style tiles, each photonic die on a
fan-out layer that embeds its electronic die (through-mold vias), and sixteen pluggable laser modules.
12/13/2026 (Reed: the Broadcom-style engines' placement "does not make any sense"; "tons of light engines in both
topologies that are effectively routing to nothing"): the Broadcom-style tiles two to a side round the switch die, each
facing it (the audit's corner pods misread slide 7's corner-on photo); and in both packages one fiber cable from each
engine to its own ports on the front panel, drawn over the laser bays (side-geometry.js MPO, LC, cpoFiberRoutes,
baillyFiberRoutes).
All static hardware is authored here. Runtime JS retains only animated signals,
labels, selection guides, and the reviewed path/anchor contract.
"""
import bpy, bmesh, math, json, pathlib
import os, shutil, subprocess, sys

# Fail fast, before minutes of modeling, if the quantize step cannot run.
# IFX_HD=<file.glb>: the same model for close film shots, uncompressed, with twice the segments on turned parts, holes and rounded
# corners and rounder edges on plates. It goes to that file; the site's own model and the .blend stay as they are.
HD = os.environ.get('IFX_HD')
SKIP_QUANTIZE = bool(HD) or os.environ.get('IFX_SKIP_QUANTIZE') == '1'
NPX = None if SKIP_QUANTIZE else (shutil.which('npx') or shutil.which('npx.cmd'))
if not SKIP_QUANTIZE and not NPX:
    sys.exit('build-cpo.py: npx not found on PATH. Install Node.js (the export is quantized with '
             '@gltf-transform/cli via npx), or set IFX_SKIP_QUANTIZE=1 to export an unquantized GLB.')
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
LAYOUT = json.loads((HERE / 'link-layout.json').read_text())
assert LAYOUT['units'] == 'cm' and len(LAYOUT['engines']) == 18
CM = .01
S = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S.unit_settings.system = 'METRIC'
S.unit_settings.scale_length = 1

def material(name, color, metal=0, rough=.4, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True
    m.diffuse_color = (*color, alpha)
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Alpha'].default_value = alpha
    if alpha < 1: m.surface_render_method = 'DITHERED'
    return m

# Materials named in UV_MATERIALS keep a 0-1 top-face UV; side-cpo-blender.js
# paints their face textures at runtime (no embedded images in the GLB).
UV_MATERIALS={'Electronic die face','Detail electronic die face','Detail EIC hybrid-bond face','Transmit ribbon','Receive ribbon','Switch ASIC silicon','Midnight laminate',
    'MZM electronic die face','Detail MZM electronic die face','MZM photonic die face','Organic build-up layers'}

nickel = material('Satin nickel retainers', (.5,.57,.62), .82,.29)
edge = material('Polished screw heads', (.68,.73,.76), .9,.22)
dark = material('Anodized recess', (.025,.038,.048), .65,.37)
pcb = material('Midnight laminate', (.018,.061,.054), .12,.49)
laminate = material('Exposed laminate edge', (.09,.14,.105), .1,.7)
black = material('Connector molding', (.026,.037,.043), .06,.49)
silk = material('Silkscreen', (.5,.66,.63), .05,.58)
copper = material('Cold plate brushed nickel', (.43,.49,.53), .86,.28)
ceramic = material('Package ceramic', (.034,.043,.050), .25,.40)
ghost = material('Cutaway cold plate', (.45,.5,.55), .35,.35,.055)
silicon = material('Polished silicon', (.025,.045,.075), .78,.20)
asic = material('Switch ASIC silicon', (1,1,1), .35,.22)
asic.node_tree.nodes.get('Principled BSDF').inputs['Emission Color'].default_value=(1,.15,.015,1)
asic.node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=0
pic = material('Photonic die passivation', (.08,.11,.16), .15,.26)
# NVIDIA-style: the switch chip on its own organic substrate, and each subassembly on a small socket interposer (a pad
# array board; Hot Chips 2025 slide 14), not one shared silicon interposer under everything.
asicSubMat = material('Switch ASIC substrate', (.035,.11,.12), .12,.45)
socketMat = material('Socket interposer', (.03,.06,.09), .15,.45)
lensMat = material('Micro-lens array', (.62,.82,.95), 0,.06,.45)
# Broadcom-style: the fan-out layer's mold compound (Hot Chips 2024 slide 13)
moldMat = material('Fan-out mold compound', (.035,.035,.04), .05,.55)
gold = material('Gold bond pads', (.67,.43,.15), .8,.28)
traceCu = material('Electrical copper', (.55,.29,.10), .82,.3)
glass = material('Glass ferrule', (.55,.76,.86), 0,.12,.32)
fiberTx = material('Transmit glass', (.37,.80,.90), 0,.2)
fiberRx = material('Receive glass', (.82,.37,.66), 0,.2)
fiberCw = material('Laser glass', (.90,.55,.20), 0,.2)
for m in [fiberTx,fiberRx,fiberCw]:
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Emission Color'].default_value=m.diffuse_color
    p.inputs['Emission Strength'].default_value=.18
eicFace = material('Electronic die face', (.03,.045,.07), .1,.25)
# Package data fibers are drawn as two flat 8-fiber ribbons per engine in a matte
# coating; the runtime paints one stripe per fiber across the ribbon (UV u).
ribbonTx = material('Transmit ribbon', (.37,.80,.90), 0,.5)
ribbonRx = material('Receive ribbon', (.82,.37,.66), 0,.5)
bondLine = material('Hybrid bond interface', (.015,.016,.02), .2,.5)
# Exploded-detail finishes: its own photonic-die material, lit ring
# modulators so they read at the rings hotspot, matte labels that do not smear.
detailPic = material('Detail photonic die cladding', (.08,.11,.16), .15,.26)
ringGlow = material('Ring modulator rim', (.37,.80,.90), 0,.25)
# The exploded EIC is bare silicon: side-cpo-blender.js paints its top (seal ring,
# per-lane driver/TIA macros, die lettering) and its hybrid-bond underside.
detailEic = material('Detail electronic die face', (.05,.06,.08), .35,.3)
bondFace = material('Detail EIC hybrid-bond face', (.25,.18,.12), .6,.35)
# The other engine views (runtime paints their faces: cpo-variants.js eicMzmTex, monoFaceTex). The Mach-Zehnder
# arms glow like the rings so the modulator reads at its hotspot; electrode segments are plated metal.
mzmEicFace = material('MZM electronic die face', (.03,.045,.07), .1,.25)
detailMzmEic = material('Detail MZM electronic die face', (.05,.06,.08), .35,.3)
mzmPicFace = material('MZM photonic die face', (.08,.11,.16), .15,.26)
buildup = material('Organic build-up layers', (.06,.09,.08), .15,.5)
bfc = material('Fiber connector body', (.10,.11,.12), .3,.4)
# The fiber cables from each engine to the front panel, and the panel's port adapters (12/13/2026). The names are the
# flow audit's (side-cpo-routes.js CPO_AUDIT.throughConnector): the moving light rides the cable into its port.
jacket = material('Fiber cable jacket', (.34,.38,.42), .05,.6)
clampMat = material('Fiber cable clamp', (.035,.04,.045), .1,.55)
adapterMat = material('Fiber port adapter', (.05,.055,.065), .2,.5)
portMat = material('Fiber port opening', (.012,.014,.018), .1,.7)
wdm = material('Wavelength multiplexer', (.30,.40,.55), .2,.25)
sinkGhost = material('Cutaway heat sink', (.62,.66,.70), .6,.35,.08)
sinkFin = material('Heat sink fins', (.70,.74,.78), .7,.3,.22)
mzArm = material('Mach-Zehnder arm', (.37,.80,.90), 0,.25)
electrode = material('Mach-Zehnder electrode', (.72,.55,.30), .85,.3)
heaterMat = material('Mach-Zehnder bias heater', (.42,.10,.06), .5,.4)
coupler = material('Fiber coupler', (.55,.70,.80), .1,.2)
# The arms glow far less than the rings: sixteen long arms at the rings' strength bloomed into one white sheet.
for m,k in [(ringGlow,3.0),(mzArm,.45)]:
    b=m.node_tree.nodes.get('Principled BSDF'); b.inputs['Emission Color'].default_value=m.diffuse_color; b.inputs['Emission Strength'].default_value=k
vgroove = material('Fiber array V-groove block', (.04,.05,.06), .1,.35)
lidGlass = material('Fiber array lid glass', (.6,.8,.95), 0,.05,.25)
epoxy = material('Fiber array epoxy', (.12,.07,.02), 0,.5)
boot = material('Connector strain relief boot', (.02,.022,.025), 0,.7)
pinSteel = material('Guide pin steel', (.42,.44,.47), .85,.5)
# Small interface cheeks are bead-blasted: polished nickel at this size only
# caught pin-point key-light glints that bloomed into white bars.
cheek = material('Bead-blasted interface cheeks', (.36,.41,.45), .7,.55)
tia = material('TIA schematic regions', (.20,.07,.15), .45,.32)
blue = material('Supply coolant pipe', (.025,.20,.36), .38,.28)
red = material('Return coolant pipe', (.38,.07,.035), .38,.28)

def group(name):
    o = bpy.data.objects.new(name, None); S.collection.objects.link(o); return o

# Two packages share the board, the substrate, the switch chip and the front-panel laser modules; each has its own
# groups, which the runtime shows one at a time (NVIDIA-style rings; Broadcom-style Mach-Zehnder, Bailly-class).
VARIANTS=['ring','mzm']
VIEW_GROUPS={'ring':['CPO_RING_PACKAGE','CPO_DIES','CPO_RETAINERS','CPO_OSA_LIDS','CPO_INTERFACES','CPO_CONDUCTORS','CPO_FIBERS','CPO_RING_ENGINES','CPO_RING_DETAIL','CPO_ELS'],
    'mzm':['CPO_MZM_PACKAGE','CPO_MZM_DIES','CPO_MZM_ENGINES','CPO_MZM_LID','CPO_MZM_CONDUCTORS','CPO_MZM_FIBERS','CPO_MZM_DETAIL','CPO_MZM_LASERS']}
groups = {name: group(name) for name in ['CPO_BOARD','CPO_PACKAGE','CPO_COLDPLATE','CPO_MZM_HEATSINK']
    +VIEW_GROUPS['ring']+VIEW_GROUPS['mzm']}

def world(p): return (p[0]*CM, -p[2]*CM, p[1]*CM)

def box(name, p, d, mat, role, bevel=.02, angle=0, uv_top=False, uv_face=3):
    # Work in native scene coordinates then convert to Blender Z-up meters.
    verts = []
    for z in [-1,1]:
        for y in [-1,1]:
            for x in [-1,1]:
                u,v = x*d[0]/2, z*d[2]/2
                xx,zz = u*math.cos(angle)-v*math.sin(angle), u*math.sin(angle)+v*math.cos(angle)
                verts.append(world((p[0]+xx,p[1]+y*d[1]/2,p[2]+zz)))
    faces = [(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)]
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(verts,[],faces); mesh.update()
    if uv_top:
        # The top face (+Y native; uv_face=2 for the bottom) spans the texture; other faces sample its dark rim.
        uv=mesh.uv_layers.new(name='UVMap')
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi=mesh.loops[li].vertex_index
                uv.data[li].uv=((vi&1),(vi>>2)&1) if poly.index==uv_face else (.002,.002)
    o=bpy.data.objects.new(name,mesh); S.collection.objects.link(o); o.parent=groups[role]; mesh.materials.append(mat)
    # Sub-0.15 mm parts get no bevel and thin parts a single chamfer: their
    # rounding is sub-pixel at every app camera but tripled the triangle count.
    if bevel and min(d)>=.015:
        mod=o.modifiers.new('Manufactured edge radius','BEVEL'); mod.width=min(bevel,min(d)*.45)*CM; mod.segments=1 if min(d)<.05 else 3
        mod=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL'); mod.keep_sharp=True
    return o

def screw(x,y,z,role,r=.08):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=r*CM,depth=.025*CM,location=world((x,y,z)))
    o=bpy.context.object; o.name='Captive fastener'; o.parent=groups[role]; o.data.materials.append(edge)
    box('Fastener recess',(x,y+.014,z),(r*1.2,.005,r*.22),dark,role,.002)

def cylinder(name, p, radius, height, mat, role, segments=24):
    small=radius<.05
    bpy.ops.mesh.primitive_cylinder_add(vertices=min(segments,8) if small else segments,radius=radius*CM,depth=height*CM,location=world(p))
    o=bpy.context.object; o.name=name; o.parent=groups[role]; o.data.materials.append(mat)
    if not small:
        b=o.modifiers.new('Turned edge radius','BEVEL'); b.width=.015*CM; b.segments=2
        o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return o

# The shapes the hardware scripts share, then the board with its parts, the package's laminate and the molded frame round it
# (12/27/2026; until then a nearly bare green board, a 10.4 cm slab on a stiffener, and four square corner clamps).
exec((HERE/'cpo-kit-helpers.py').read_text(encoding='utf-8'))
exec((HERE/'cpo-board-parts.py').read_text(encoding='utf-8'))
# The switch chip: NVIDIA's photo shows a die wider than deep on a substrate wider than deep, long edges toward the
# pairs (side-geometry ASIC_DIE, ASIC_SUB: half extents [x, z]); the Broadcom-style die stays the representative square.
RP=LAYOUT['variants']['ringPackage']; OSA=RP['osa']; SUBX,SUBZ=RP['asicSub']; DIES=RP['asicDie']
box('Switch ASIC substrate',(0,1.45,0),(2*SUBX,.1,2*SUBZ),asicSubMat,'CPO_RING_PACKAGE',.02)
# One socket interposer per subassembly: its footprint plus a margin outward that shows its pad array.
SOCKET_MARGIN=.14
for (side,t0,r),(x0,z0,x1,z1) in zip(LAYOUT['subassemblies'],RP['osaRects']):
    out=[(1,0),(0,1),(-1,0),(0,-1)][side]; tan=(-out[1],out[0]); angle=side*math.pi/2
    c=(out[0]*(r+SOCKET_MARGIN/2)+tan[0]*t0, out[1]*(r+SOCKET_MARGIN/2)+tan[1]*t0)
    box('Socket interposer',(c[0],1.45,c[1]),(OSA['D']+SOCKET_MARGIN,.1,OSA['L']-.04),socketMat,'CPO_RING_PACKAGE',.015,angle)
    for k in range(14):
        tt=t0+(k-6.5)*(OSA['L']-.3)/13; rr=r+OSA['D']/2+SOCKET_MARGIN/2
        box('Socket pad',(out[0]*rr+tan[0]*tt,1.503,out[1]*rr+tan[1]*tt),(.06,.006,.06),gold,'CPO_RING_PACKAGE',0)
# Broadcom-style: the engines sit with the switch chip on a common organic substrate (Bailly release); its build-up
# layers stand on the package substrate as one block whose top is at the height of the ring package's chip substrate,
# so the switch chip seats the same (12/12/2026; until then a thin sheet 3.6 mm above the substrate, and the tiles read
# as floating). The top face keeps a UV: side-cpo-blender.js paints its routing, pads and silkscreen.
MZM_SUB=LAYOUT['variants']['bailly']['stack']['sub']
MZM_BU=2*LAYOUT['variants']['bailly']['buildup']             # 7 cm since 12/13/2026 (9 before): a little larger than the lid
box('Organic build-up layers',(0,(MZM_SUB[0]+MZM_SUB[1])/2,0),(MZM_BU,MZM_SUB[1]-MZM_SUB[0],MZM_BU),buildup,'CPO_MZM_PACKAGE',.02,uv_top=True)
# Underfill (representative) skirts the bare die on its substrate; there is
# no published lid or stiffener around it, so none is drawn.
underfill = material('Underfill epoxy', (.14,.08,.03), 0,.5)
for kind,role in [('ring','CPO_RING_PACKAGE'),('mzm','CPO_MZM_PACKAGE')]:
    hx,hz=DIES[kind]
    if kind=='ring': continue   # cpo-film-parts.py draws a concave fillet round this die
    for z in [-(hz+.035),hz+.035]: box('Underfill fillet',(0,1.54,z),(2*hx+.13,.07,.06),underfill,role,.02)
    for x in [-(hx+.035),hx+.035]: box('Underfill fillet',(x,1.539,0),(.06,.068,2*hz),underfill,role,.02)

# Six open retainers, three engines each, in NVIDIA's pinwheel (side-geometry SUBS: [side, offset, radius]), each
# the lid's footprint (side-geometry OSA). Their central apertures expose the reviewed EIC/PIC surfaces (a cutaway: NVIDIA's
# subassemblies are closed under a metal lid). Front/back walls stay below the fibers' height.
for side,t0,rc in LAYOUT['subassemblies']:
    out=[(1,0),(0,1),(-1,0),(0,-1)][side]; tan=(-out[1],out[0])
    cx,cz=out[0]*rc+tan[0]*t0,out[1]*rc+tan[1]*t0
    angle=side*math.pi/2
    def pos(radial,tangent,y): return (cx+out[0]*radial+tan[0]*tangent,y+.15,cz+out[1]*radial+tan[1]*tangent)
    D,L=OSA['D'],OSA['L']
    box('Subassembly carrier',pos(0,0,1.415),(D,.1,L),dark,'CPO_RETAINERS',.035,angle)
    for r in [-(D/2-.13),D/2-.13]:
        railY=1.25 if r>0 else 1.38
        box('Machined retainer rail',pos(r,0,railY),(.24,.16,L-.08),nickel,'CPO_RETAINERS',.04,angle)
        box('Retainer underside seam',pos(r,0,railY-.095),(.22,.025,L-.16),dark,'CPO_RETAINERS',.008,angle)
    for t in [-(L/2-.09),L/2-.09]:
        box('Retainer end bridge',pos(0,t,1.37),(D+.1,.14,.14),nickel,'CPO_RETAINERS',.035,angle)
        for r in [-(D/2-.12),D/2-.12]:
            p=pos(r,t,1.35 if r>0 else 1.48); screw(*p,'CPO_RETAINERS',r=.075)

# The lid over each subassembly (12/04/2026; Reed: "Nvidia cpo has an outer package that we don't have/see", "the
# placement of the light engines does not match with the picture", then "the two ... side by side are flush" and "the
# little notch ... facing the switch, seems to wedge in with the light engine on the side of it"). NVIDIA's photo
# (turned square to the lids) and its Hot Chips 2025 render (slide 13) show six identical pale plated lids: a broad
# bar on the chip side with a small tab toward the chip, two arms outward (one narrow, set in from the bar's end; one
# wide, with an ear past the bar's other end), and between the arms, in the lid's outer half, a window over the three
# engines; a screw in the wide arm's outer end and one in the bar's far end. Side by side, one lid's ear lies over the
# next one's bar end; at a corner the next side's lid ends beside the tab. In the photo a black fiber connector sits
# over each window; here the window stays open, as in the render, so the engines show. The lids are their own group,
# so the page shows the package closed and lifts them off.
# Representative: NVIDIA publishes no drawing of the lid; the proportions are read from the photo (side-geometry.js).
# One plate each since 12/27/2026, with rounded corners and open screw holes, as in the photo and the render (six boxes
# side by side until then, whose seams showed); a slightly raised field marks the window's frame.
lidMat = material('Optical subassembly lid nickel', (.74,.715,.67), .9,.40)
LID_PLATE, LID_T = 1.72, .06                                  # plate center (pos adds .15), thickness
LID_BAR, LID_OUTER = .72, .12                                 # the chip-side bar's depth, the thin outer bar's
LID_STEP, LID_NARROW, LID_WIDE = .25, .21, .33                # along the side: the bar's run past the narrow arm, the arms
LID_EAR, LID_EAR_FROM = .16, .92                              # the wide arm's ear past the bar's end, from this depth outward
LID_TAB_T, LID_TAB_W, LID_TAB_D = .14, .62, .14               # the tab toward the chip: its place along the side, width, depth
LID_HOLE = .066                                                # the screw holes' radius
lidScrew = material('Lid fastener', (.20,.20,.205), .8,.5); lidBore = material('Lid screw recess', (.006,.006,.007), 0,.95)
lid_screws=0
for i,(side,t0,rc) in enumerate(LAYOUT['subassemblies']):
    out=[(1,0),(0,1),(-1,0),(0,-1)][side]; tan=(-out[1],out[0])
    cx,cz=out[0]*rc+tan[0]*t0,out[1]*rc+tan[1]*t0
    D,L=OSA['D'],OSA['L']
    tA,tB=-L/2+LID_STEP+LID_NARROW, L/2-LID_WIDE               # the window, along the side
    lidAt=lambda q_,t_,h_: (cx+out[0]*(q_-D/2)+tan[0]*t_, h_+.15, cz+out[1]*(q_-D/2)+tan[1]*t_)   # q from the chip-side edge
    rects=[((0,LID_BAR),(-L/2,L/2)), ((-LID_TAB_D,0),(LID_TAB_T-LID_TAB_W/2,LID_TAB_T+LID_TAB_W/2)),
           ((LID_BAR,D),(tA-LID_NARROW,tA)), ((LID_BAR,D),(tB,L/2)), ((LID_EAR_FROM,D),(L/2,L/2+LID_EAR)), ((D-LID_OUTER,D),(tA,tB))]
    inside=lambda u,v: any(a<u<b and c<v<d for (a,b),(c,d) in rects)
    holes=[(D-.27,L/2-.09), (LID_BAR/2,-L/2+LID_STEP/2), (LID_BAR*.42,L/2-.16), (D-.2,tA-LID_NARROW/2)]
    us=[v for (a,b),_ in rects for v in (a,b)]; vs=[v for _,(c,d) in rects for v in (c,d)]
    cells=grid(us,vs,lambda u,v: not inside(u,v))
    y0,y1=LID_PLATE-LID_T/2,LID_PLATE+LID_T/2
    plate=panel('Subassembly lid plate',cells,y0,y1,lidMat,'CPO_OSA_LIDS',at=lidAt,bevel=0,round_=.07)
    drill(plate,[lidAt(hu,hv,0)[::2] for hu,hv in holes],LID_HOLE,y0+.1,y1+.2,.014)
    for hu,hv in holes:                                        # a chamfered hole through the plate, a dark screw sunk in it (second round, 12/27/2026: flat dark disks until then)
        x_,y_,z_=lidAt(hu,hv,y1); sunk_screw(x_,z_,y_,LID_HOLE,'CPO_OSA_LIDS',lidScrew,lidBore); lid_screws+=1
    # walls down to the retainer on the chip side and the two ends; the outer side stays open for the fibers
    angle=side*math.pi/2
    for (qa,qb),(ta,tb) in [((.03,.08),(-L/2+.03,L/2-.03)), ((.03,D-.03),(L/2-.08,L/2-.03)), ((.03,LID_BAR-.03),(-L/2+.03,-L/2+.08)), ((LID_BAR-.03,D-.03),(tA-LID_NARROW+.03,tA-LID_NARROW+.08))]:
        c_=lidAt((qa+qb)/2,(ta+tb)/2,1.58); lean(c_,(qb-qa,.22,tb-ta),lidMat,'CPO_OSA_LIDS',skip='bt',angle=angle)
print('IFX_CPO_LIDS',len(LAYOUT['subassemblies']),'lids',lid_screws,'holes')

# External laser sources as front-panel pluggables, one OSFP-size module each (NVIDIA's Hot Chips 2025 slide 14
# shows its ELS module as a long pluggable with a pull tab; 22.58 mm wide and about 100 mm long, as in the OIF ELSFP
# class: naddod-elsfp-datasheet, a third-party module). Height, shell detail and the bezel are representative.
# Each body runs from its laser exit, facing the package at x0, out to the front panel; the pull tab and label sit
# outside the panel; a host connector under its inner end brings power; a receptacle frame rings the laser exit.
# Nothing crosses that exit. Lighter satin anodize and a wider edge radius: the bodies must separate from the black
# ground in the overview, where a dark mirror finish reflected only it.
elsBody = material('Laser module anodized body', (.30,.33,.37), .6,.38)
elsFin = material('Laser module heat-sink fins', (.42,.44,.47), .85,.3)
bezel = material('Front panel bezel', (.15,.16,.18), .6,.42)
ELS=RP['els']; X0,LEN,EW,EH,EY=ELS['x0'],ELS['len'],ELS['w'],ELS['h'],ELS['y']; PANEL=ELS['panel']
# The five modules themselves are drawn in cpo-film-parts.py (finned shell, screws, spring fingers, label, pull tab).
# The front panel's bezel (the laser bays over the port rows) is drawn there too; `edges` are the bays' bounds.
zs=RP['elsZ']; edges=[zs[0]-EW/2-.5]+[(a+b)/2 for a,b in zip(zs,zs[1:])]+[zs[-1]+EW/2+.5]

BL0=LAYOUT['variants']['bailly']; PL=BL0['pls']                # the Broadcom-style package's sixteen modules: cpo-mzm-parts.py

# A lifted, open-center cold-plate study. The translucent center is explicitly
# an x-ray cutaway; opaque perimeter and fittings supply mechanical edge cues.
for z in [-4.77,4.77]: box('Cold plate perimeter',(0,4.2,z),(9.8,.35,.26),copper,'CPO_COLDPLATE',.06)
for x in [-4.77,4.77]: box('Cold plate perimeter',(x,4.2,0),(.26,.35,9.28),copper,'CPO_COLDPLATE',.06)
box('X ray center',(0,4.2,0),(9.27,.32,9.27),ghost,'CPO_COLDPLATE',.03)
for x in [-4.65,4.65]:
    for z in [-4.65,4.65]: screw(x,4.395,z,'CPO_COLDPLATE',.10)
# Representative skived-fin microchannels inside the x-rayed center. They follow
# the drawn coolant path: down the supply leg (x=-1.4), across at z=3, back up
# the return leg (x=+1.4). Fins run parallel to the flow; none sits on a flow line.
supplyFin = material('Cold plate supply channels', (.08,.34,.9), .2,.3,.32)
returnFin = material('Cold plate return channels', (.95,.32,.08), .2,.3,.32)
for m in [supplyFin,returnFin]:
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Emission Color'].default_value=m.diffuse_color
    p.inputs['Emission Strength'].default_value=.9
for sx,m in [(-1,supplyFin),(1,returnFin)]:
    for k in range(10):
        x=sx*(.28+k*.25)
        if abs(abs(x)-1.4)<.06: continue
        box('Microchannel fin',(x,4.2,-.72),(.028,.14,7.0),m,'CPO_COLDPLATE',0)
for k in range(7):
    box('Microchannel fin',(0,4.2,2.72+k*.16),(5.3,.14,.028),returnFin,'CPO_COLDPLATE',0)
for x in [-1.4,1.4]:
    cylinder('Coolant fitting flange',(x,4.45,-4.2),.43,.16,nickel,'CPO_COLDPLATE')
    cylinder('Coolant hex nut',(x,4.57,-4.2),.36,.17,edge,'CPO_COLDPLATE',6)
    for y in [4.69,4.83,4.97]: cylinder('Fitting collar',(x,y,-4.2),.305,.055,nickel,'CPO_COLDPLATE')

# The exploded 2.5x engine is a separate diagram. A subtle backing gives the
# photonic die a finished edge without changing its waveguides or bond guides.
RD=RP['detail']
RDIE=LAYOUT['variants']['die']['ring']
box('Detail die backing',(RD['DX'],RD['DY']-.155,RD['DZ']),(RDIE['L']*RD['s']+.15,.15,RDIE['W']*RD['s']+.12),ceramic,'CPO_RING_DETAIL',.04)

# Complete physical internals. Path locations match side-cpo.js, while the
# close-up PIC topology is now actual Blender geometry instead of a flat map.
def segment(name,a,b,r,mat,role,n=8):
    a,b=Vector(world(a)),Vector(world(b)); d=b-a
    if d.length<1e-9:return
    q=d.to_track_quat('Z','Y'); verts=[]
    for center in [a,b]:
        for k in range(n):verts.append(center+q@Vector((r*CM*math.cos(k*math.tau/n),r*CM*math.sin(k*math.tau/n),0)))
    faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces.extend((k,(k+1)%n,(k+1)%n+n,k+n) for k in range(n))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);S.collection.objects.link(o)
    o.parent=groups[role];o.data.materials.append(mat)
    return o

def path(name,pts,r,mat,role,n=8):
    for a,b in zip(pts,pts[1:]):segment(name,a,b,r,mat,role,n)

def round_corners(pts,keep=lambda k,n:False,radius=.5,steps=6):
    # Identical to roundCorners() in side-cpo.js: the animated light rides this path.
    out=[pts[0]]
    for k in range(1,len(pts)-1):
        p,a,b=pts[k],pts[k-1],pts[k+1]
        if keep(k,len(pts)): out.append(p); continue
        la=math.dist(a,p); lb=math.dist(b,p); d=min(radius,la*.45,lb*.45)
        p1=[v+(a[j]-v)/la*d for j,v in enumerate(p)]; p2=[v+(b[j]-v)/lb*d for j,v in enumerate(p)]
        for st in range(steps+1):
            t=st/steps; u=1-t
            out.append([u*u*p1[j]+2*u*t*v+t*t*p2[j] for j,v in enumerate(p)])
    out.append(pts[-1]); return out

def keep_cw(k,n): return False   # every laser-fiber corner rounded (design rule 5), as keepCwCorner

def tube(name,pts,r,mat,role,n=6):
    # One continuous tube (shared rings, end caps only) along a rounded path.
    P=[Vector(world(p)) for p in pts]; verts=[]; ref=None
    for i,c in enumerate(P):
        d=(P[min(len(P)-1,i+1)]-P[max(0,i-1)]).normalized()
        if ref is None: ref=d.orthogonal().normalized()
        u=(ref-d*ref.dot(d)).normalized(); v=d.cross(u); ref=u
        for k in range(n):
            a=k*math.tau/n; verts.append(c+(u*math.cos(a)+v*math.sin(a))*r*CM)
    faces=[tuple(reversed(range(n))),tuple(range(n*(len(P)-1),n*len(P)))]
    for i in range(len(P)-1):
        for k in range(n): faces.append((i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    for f in mesh.polygons: f.use_smooth=True
    o=bpy.data.objects.new(name,mesh);S.collection.objects.link(o);o.parent=groups[role];mesh.materials.append(mat)
    return o

# The ribbons are drawn as their fibers (cpo-ribbon-ridged.py defines ribbon(); the flat strip stays for reference).
exec((HERE/'cpo-ribbon-ridged.py').read_text(encoding='utf-8'))
def _flat_ribbon(name,lanes,mat,role,half=.127,thick=.006):
    # One flat ribbon over parallel lanes (identical shapes offset sideways).
    rounded=[round_corners(l) for l in lanes]
    center=[[sum(r[i][j] for r in rounded)/len(rounded) for j in range(3)] for i in range(len(rounded[0]))]
    side=Vector(rounded[-1][0])-Vector(rounded[0][0]); side.normalize()
    verts=[];uvs=[];n=len(center)
    for i,c in enumerate(center):
        a=Vector(center[max(0,i-1)]); b=Vector(center[min(n-1,i+1)]); d=(b-a).normalized()
        nrm=d.cross(side).normalized()
        if nrm.y<0: nrm=-nrm
        c=Vector(c)
        for sw,sn in [(-1,1),(1,1),(1,-1),(-1,-1)]:
            q=c+side*(sw*half)+nrm*(sn*thick/2); verts.append(world(tuple(q)))
    faces=[];uv=[]
    for i in range(n-1):
        o,m=4*i,4*i+4
        for k in range(4):
            k2=(k+1)%4; faces.append((o+k,o+k2,m+k2,m+k))
    faces.append((0,3,2,1)); faces.append((4*(n-1),4*(n-1)+1,4*(n-1)+2,4*(n-1)+3))
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(verts,[],faces); mesh.update()
    layer=mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi=mesh.loops[li].vertex_index; corner=vi%4
            layer.data[li].uv=((0 if corner in (0,3) else 1),(vi//4)/(n-1))
    o=bpy.data.objects.new(name,mesh);S.collection.objects.link(o);o.parent=groups[role];mesh.materials.append(mat)
    return o

def flat_trace(a,b,y,width,role):
    dx,dz=b[0]-a[0],b[1]-a[1]
    box('Copper substrate trace',((a[0]+b[0])/2,y,(a[1]+b[1])/2),
        (math.hypot(dx,dz),.004,width),traceCu,role,0,math.atan2(dz,dx))

for kind,role in [('ring','CPO_DIES'),('mzm','CPO_MZM_DIES')]:
    box('Bare switch ASIC',(0,1.62,0),(2*DIES[kind][0],.1,2*DIES[kind][1]),asic,role,.02,uv_top=True)
# Both designs follow the signal path: electrical edge (frame x 0, local -x) toward the switch chip, fiber edge
# (frame x W, local +x) toward the package edge, transmit and receive lanes in fiber order, each driver block over its
# modulator and each TIA over its photodiode. Layout numbers come from side-geometry.js through link-layout.json
# (CPO_DIE, CPO_RING, CPO_MZM, CPO_EIC, BAILLY).
VAR=LAYOUT['variants']; RG=VAR['ring']; MZ=VAR['mzm']; EICR=VAR['eic']; DIE=VAR['die']; BL=VAR['bailly']
def eic_box(kind,scale):
    x0,y0,x1,y1=EICR[kind]; d=DIE[kind]
    return ((-d['L']/2+(x0+x1)/2/d['fw']*d['L'])*scale,(-d['W']/2+(y0+y1)/2/d['fh']*d['W'])*scale,(x1-x0)/d['fw']*d['L']*scale,(y1-y0)/d['fh']*d['W']*scale)
def frame(kind,cx,cy,cz,scale,angle):
    d=DIE[kind]; pw,pd=d['L']*scale,d['W']*scale
    def w(x,y,z):return(cx+x*math.cos(angle)-z*math.sin(angle),cy+y,cz+x*math.sin(angle)+z*math.cos(angle))
    def px(v):return -pw/2+v/d['fw']*pw
    def pz(v):return -pd/2+v/d['fh']*pd
    return pw,pd,w,px,pz

# ---- NVIDIA-style: an EIC stacked on a micro-ring PIC (the Quantum-X package) ----
def photonic_die(cx,cy,cz,scale,angle,kind,exploded=False):
    role='CPO_RING_DETAIL' if exploded else 'CPO_RING_ENGINES'
    pw,pd,w,px,pz=frame('ring',cx,cy,cz,scale,angle)
    box('Photonic PIC',w(0,0,0),(pw,.15 if exploded else .06,pd),detailPic if exploded else pic,role,.005*scale,angle)
    ey=.95 if exploded else .073
    # The electronic die over its rect of the photonic die (CPO_EIC), set back from the fiber landing.
    ex,ez,ew,ed=eic_box('ring',scale)
    box('Electronic EIC',w(ex,ey,ez),(ew,.12 if exploded else .07,ed),detailEic if exploded else eicFace,role,.005*scale,angle,uv_top=True)
    if not exploded:
        box('Hybrid bond line',w(ex,.0340,ez),(ew-.02,.007,ed-.022),bondLine,role,0,angle); return
    top=.082;radius=.0045
    # The underside: a hybrid-bond pad array (painted, representative pitch) on a thin face just below the die,
    # seen when the exploded view is orbited low. Upper bond pads hang just below it, not flush with its top.
    box('EIC hybrid-bond face',w(ex,ey-.06,ez),(ew-.02*scale,.004,ed-.022*scale),bondFace,role,0,angle,uv_top=True,uv_face=2)
    GC=RP['gcX']
    path('CW bus',[w(px(GC),top,pz(RG['busY'])),w(px(RG['manX']),top,pz(RG['busY'])),w(px(RG['manX']),top,pz(RG['rows'][7]))],radius,fiberCw,role)
    for row,(rx,ringz),(bx,bz) in zip(RG['rows'],RG['rings'],RG['pads']):
        path('CW branch',[w(px(RG['manX']),top,pz(row)),w(px(rx-14),top,pz(row))],radius,fiberCw,role)
        path('TX waveguide',[w(px(rx-14),top,pz(row)),w(px(GC),top,pz(row))],radius,fiberTx,role)
        r=RG['ringR'];pts=[w(px(rx+r*math.cos(k*math.tau/32)),top,pz(ringz+r*math.sin(k*math.tau/32))) for k in range(33)]
        tube('Ring modulator',pts,.0065,ringGlow,role,6)
        # The ring's bond pad sits beside the ring at its center height (RING.bondAt in side-kit.js); its driver
        # block on the EIC is centered over the ring.
        for by in [.09,.875]:cylinder('Face bonding pad',w(px(bx),by,pz(bz)),.020,.025,gold,role,12)
    # Receive: the waveguides run in from the fiber strip to the photodiodes, which sit under their TIAs.
    pdx=RG['pdX']
    for rxrow in RG['rxRows']:
        path('RX waveguide',[w(px(GC),top,pz(rxrow)),w(px(pdx+13),top,pz(rxrow))],radius,fiberRx,role)
        box('Photodiode',w(px(pdx),top,pz(rxrow)),(26/512*pw,.012,12/384*pd),tia,role,.004,angle)
        for by in [.09,.875]:cylinder('Face bonding pad',w(px(pdx),by,pz(rxrow)),.033,.025,gold,role,12)
    # Surface coupling (NVIDIA: "COUPE uLens with surface coupling", Hot Chips 2025 slide 14): a grating coupler per
    # fiber on the strip past the electronic die, a micro-lens over each, and a glass fiber block on top that turns
    # each fiber's light down onto its lens; the fibers leave the block level. Shapes and sizes representative.
    FB=RP['detail']['FB']
    for row in [RG['busY']]+RG['rows']+RG['rxRows']:
        box('Grating coupler',w(px(GC+7),.079,pz(row)),(18/512*pw,.008,14/384*pd),coupler,role,0,angle)
        cylinder('Micro-lens',w(px(GC+7),.096,pz(row)),.034,.022,lensMat,role,12)
    x1=ex+ew/2                                      # the electronic die's outer edge: the strip runs from here
    box('Micro-lens array',w((x1+pw/2)/2,.114,0),(pw/2-x1-.04,.012,pd-.12),lensMat,role,0,angle)
    box('Glass fiber attach',w((x1+pw/2)/2+.15,FB-.04,0),(pw/2-x1+.3,.28,pd-.1),glass,role,.01,angle)
    # A stub of package trace into the EIC's electrical edge.
    for j in range(6):box('Detail electrical trace',w(ex-ew/2-.8,.95,-.55+j*.22),(1.6,.01,.05),traceCu,role,.002,angle)
    for i in range(8):
        for zz,m in [(pz(50+i*20),fiberTx),(pz(214+i*20),fiberRx)]:
            path('Detail fiber',[w(px(GC+7),FB,zz),w(pw/2+2.6,FB,zz)],.02,m,role)
    for d in [-.07,.07]:path('Detail laser fiber',[w(px(GC+7),FB,pz(24)+d),w(pw/2+2.6,FB,pz(24)+d)],.02,fiberCw,role)

for i,(e,conn) in enumerate(zip(LAYOUT['engines'],LAYOUT['connectors'])):
    x,z=e['x'],e['z'];out,tan=e['out'],e['tan'];angle=e['rot']
    photonic_die(x,1.65,z,1,angle,'ring')
    # Fiber attach on top (surface coupling, NVIDIA Hot Chips 2025 slide 14): a micro-lens array on the photonic die's
    # strip past the electronic die, and a clear fiber block on it holding the 16 data and 2 laser fibers, which leave
    # it level, outward. Representative sizes.
    def fp(r,t,y): return (x+out[0]*r+tan[0]*t,y,z+out[1]*r+tan[1]*t)
    sx0=eic_box('ring',1)[0]+eic_box('ring',1)[2]/2; sx1=DIE['ring']['L']/2; sw=sx1-sx0; sc=(sx0+sx1)/2
    box('Micro-lens array',fp(sc,0,1.686),(sw-.01,.012,DIE['ring']['W']-.04),lensMat,'CPO_INTERFACES',0,angle)
    box('Engine glass ferrule',fp(sc+.03,0,1.746),(sw+.06,.108,DIE['ring']['W']-.03),lidGlass,'CPO_INTERFACES',.008,angle)
    FP=RP['fiberPitch']
    for j in range(16):
        box('Fiber in block',fp(sc+.03,(j-7.5)*FP,RP['fiberY']),(sw+.06,.007,.012),fiberTx if j<8 else fiberRx,'CPO_INTERFACES',0,angle)
    for j in range(2):
        box('Fiber in block',fp(sc+.03,RP['cwT0']+j*FP,RP['fiberY']),(sw+.06,.007,.012),fiberCw,'CPO_INTERFACES',0,angle)
    # A wide, evenly pitched bus (Reed, 10/02/2026, revised after review): each lane already at its own offset
    # leaving the ASIC's SerDes edge (narrowed only where engineBusWidth found a same-side neighbour or the
    # chip's own face required it), spreading to full width by the engine's own inner edge, then straight into
    # the die to its driver or TIA cell (every lane, 16) -- the same points the native build draws
    # (engineBusWidth/engineBusPoint via link-layout.json's ringBus).
    for asic,entry,land in VAR['ringBus'][i]:
        flat_trace(tuple(asic),tuple(entry),1.041,.025,'CPO_CONDUCTORS')
        flat_trace(tuple(entry),tuple(land),1.041,.025,'CPO_CONDUCTORS')
    ex,ez=conn
    routes=LAYOUT['fiberRoutes'][i]
    # each ribbon as wide as its 8 fibers at their pitch (they sit close now the engines are NVIDIA's size); they end
    # in the connector at the package edge, where one round cable takes the 16 fibers on to the front panel
    ribbon('Engine tx ribbon',routes['tx'],ribbonTx,'CPO_FIBERS',half=4*RP['fiberPitch']-.002)
    ribbon('Engine rx ribbon',routes['rx'],ribbonRx,'CPO_FIBERS',half=4*RP['fiberPitch']-.002)
    for points in routes['cw']:tube('Engine cw fiber',round_corners(points,keep_cw,.4),.008,fiberCw,'CPO_FIBERS')
    for points in routes['cable']:tube('Engine fiber cable',round_corners(points,radius=RP['cableBend'],steps=10),RP['cableR'],jacket,'CPO_FIBERS',10)
    # MT-style ferrule connector at the package edge (representative geometry): molded body, boot and latch, sized to
    # the engine's 0.56 cm pitch (NVIDIA's slide shows detachable fiber connectors; their size is not published).
    def cp(r,t,y): return (ex+out[0]*r+tan[0]*t,y,ez+out[1]*r+tan[1]*t)
    box('Package fiber guide',cp(0,.035,1.2),(.36,.22,.5),black,'CPO_INTERFACES',.03,angle)
    box('Connector latch',cp(-.02,.035,1.325),(.14,.04,.16),black,'CPO_INTERFACES',.012,angle)
    box('Connector strain relief boot',cp(.22,.035,1.2),(.08,.13,.44),boot,'CPO_INTERFACES',.02,angle)

photonic_die(RD['DX'],RD['DY'],RD['DZ'],RD['s'],math.pi,'ring',True)

# ---- Broadcom-style: eight Mach-Zehnder tiles, two to a side round the switch die (a 51.2T Bailly-class package) ----
# Broadcom's Hot Chips 2024 slides: the engines two off each edge of the switch die, facing it (slides 7 and 12), each a
# photonic die flip-chipped on a fan-out layer that embeds the 7 nm electronic die in mold compound, with through-mold
# vias beside it (slide 13, "SiPh PIC + 7nm CMOS EIC + FOWLP"). Each tile: that stack, its photonic die's face painted
# at runtime with the same layout the detail models in 3D, a fiber connector (BFC) at its outer end; package traces
# from the switch chip's SerDes edge to its inner end; one fiber cable to its 16 duplex LC ports on the front panel,
# where its 16 fiber pairs fan out (slide 7's cable assembly), and two laser fibers.
ST=BL['stack']; FO0,FO1=ST['fo']; PIC0,PIC1=ST['pic']
MY=(PIC0+PIC1)/2; EICY=(FO0+FO1)/2   # the photonic die's center on the fan-out layer; the embedded electronic die's
def mzm_tile(cx,cy,cz,scale,angle,exploded):
    role='CPO_MZM_DETAIL' if exploded else 'CPO_MZM_ENGINES'
    pw,pd,w,px,pz=frame('mzm',cx,cy,cz,scale,angle)
    box('Photonic PIC',w(0,0,0),(pw,.15 if exploded else PIC1-PIC0,pd),detailPic if exploded else mzmPicFace,role,.005*scale,angle,uv_top=not exploded)
    ey=BL['detail']['EY'] if exploded else EICY-cy
    ex,ez,ew,ed=eic_box('mzm',scale)
    eh=.12 if exploded else FO1-FO0+.002
    box('Electronic EIC',w(ex,ey,ez),(ew,eh,ed),detailMzmEic if exploded else mzmEicFace,role,.005*scale,angle,uv_top=True)
    if not exploded:
        # the fan-out layer's mold compound around the electronic die, under the whole photonic die
        mx0=ex+ew/2+.004; box('Fan-out mold compound',w((mx0+pw/2)/2,ey,0),(pw/2-mx0,FO1-FO0,pd),moldMat,role,0,angle)
        for zz in [-(pd/2-.002),pd/2-.002]: box('Fan-out mold compound',w(ex,ey,zz),(ew,FO1-FO0,.004),moldMat,role,0,angle)
        # the fiber connector at the outer end, its latch on top
        cl=BL['conn'][1]-BL['conn'][0]                                  # its length along the tile (side-geometry.js BAILLY.conn)
        box('Fiber connector',w(pw/2+cl/2,.09,0),(cl,BL['connH'],pd),bfc,role,.03,angle)
        box('Connector latch',w(pw/2+cl/2,.09+BL['connH']/2+.02,0),(cl/2,.04,pd*.5),black,role,.012,angle)
        return
    # All 64 lanes each way, at the lane pitch: thin waveguides (radius r), electrodes and heaters just above them,
    # bond pads under the photonic die's electrodes and photodiodes and on the electronic die below, sized to the pitch.
    # The photonic die is drawn face up so its circuits show; in the package it is flip-chipped face down.
    top=.082;r=.003;fx=pw/DIE['mzm']['fw'];fz=pd/DIE['mzm']['fh']
    # The fan-out layer around the electronic die: a mold-compound strip past its outer edge, under the photonic die,
    # with through-mold vias (TMVs) carrying the package's signals and power up to the redistribution layer. Two
    # columns drawn; their count, pitch and size are representative.
    m0,m1=MZ['mold']
    box('Fan-out mold compound',w(px((m0+m1)/2),ey,0),((m1-m0)*fx,.12,pd-.02),moldMat,role,.004,angle)
    for tx in MZ['tmvX']:
        for tz in MZ['tmvZ']:cylinder('Through-mold via',w(px(tx),ey,pz(tz)),.03,.125,traceCu,role,8)
    PB,EB=-.087,ey+.072      # bond heights: under the photonic die, on top of the electronic die
    gbox=lambda name,rc,mat:box(name,w(px((rc[0]+rc[2])/2),.079,pz((rc[1]+rc[3])/2)),((rc[2]-rc[0])*fx,.01,(rc[3]-rc[1])*fz),mat,role,0,angle)
    # the two laser buses: in at the fiber edge, along the die to a trunk at the electrical end
    for f,lz in enumerate(MZ['lasers']):
        groups=[g for g,feed in enumerate(MZ['feeds']) if feed==f]; far=MZ['txOut'][groups[0] if f else groups[-1]]
        path('CW bus',[w(px(MZ['coupler'][1]),top,pz(lz)),w(px(MZ['trunkX']),top,pz(lz)),w(px(MZ['trunkX']),top,pz(far))],.004,fiberCw,role)
    a=MZ['arm']
    for g in range(len(MZ['txOut'])):
        dm,mx,rd=MZ['demux'][g],MZ['mux'][g],MZ['rxDemux'][g]
        path('CW bus',[w(px(MZ['trunkX']),top,pz(MZ['txOut'][g])),w(px(dm[0]),top,pz(MZ['txOut'][g]))],r,fiberCw,role)
        gbox('Wavelength demultiplexer',dm,wdm); gbox('Wavelength multiplexer',mx,wdm); gbox('Wavelength demultiplexer',rd,wdm)
        path('TX waveguide',[w(px(mx[2]),top,pz(MZ['txOut'][g])),w(px(MZ['coupler'][1]),top,pz(MZ['txOut'][g]))],r,fiberTx,role)
        path('RX waveguide',[w(px(MZ['coupler'][1]),top,pz(MZ['rxIn'][g])),w(px(rd[2]),top,pz(MZ['rxIn'][g]))],r,fiberRx,role)
        for i in range(4*g,4*g+4):
            row=MZ['rows'][i]
            path('CW branch',[w(px(dm[2]),top,pz(row)),w(px(MZ['split']),top,pz(row))],r,fiberCw,role)
            for sgn in [-1,1]:
                path('Mach-Zehnder arm',[w(px(MZ['split']),top,pz(row)),w(px(MZ['armIn']),top,pz(row+sgn*a)),w(px(MZ['armOut']),top,pz(row+sgn*a)),w(px(MZ['join']),top,pz(row))],r,mzArm,role,6)
            # three electrode segments along both arms (one bar per segment over the pair), then the bias heater
            for s0,s1 in MZ['segs']:
                box('Mach-Zehnder electrode segment',w(px((s0+s1)/2),.088,pz(row)),((s1-s0)*fx,.004,MZ['elecW']*fz),electrode,role,0,angle)
            h0,h1=MZ['heater']
            box('Mach-Zehnder bias heater',w(px((h0+h1)/2),.088,pz(row)),((h1-h0)*fx,.004,MZ['elecW']*fz),heaterMat,role,0,angle)
            path('TX waveguide',[w(px(MZ['join']),top,pz(row)),w(px(mx[0]),top,pz(row))],r,fiberTx,role)
            for pad in MZ['pads']:
                cylinder('Face bonding pad',w(px(pad),PB,pz(row)),.0065,.012,gold,role,8)
                cylinder('Face bonding pad',w(px(pad),EB,pz(row)),.0065,.025,gold,role,8)
            rr=MZ['rxRows'][i]
            path('RX waveguide',[w(px(rd[0]),top,pz(rr)),w(px(MZ['pdX']+MZ['pdW']/2),top,pz(rr))],r,fiberRx,role)
            box('Photodiode',w(px(MZ['pdX']),top,pz(rr)),(MZ['pdW']*fx,.012,MZ['pdH']*fz),tia,role,0,angle)
            cylinder('Face bonding pad',w(px(MZ['pdX']),PB,pz(rr)),.0065,.012,gold,role,8)
            cylinder('Face bonding pad',w(px(MZ['pdX']),EB,pz(rr)),.0065,.025,gold,role,8)
    # edge couplers at the fiber edge (Broadcom describes edge-coupled fiber attach): lasers in, transmit out, receive in
    c0,c1=MZ['coupler']
    for row in MZ['lasers']+MZ['txOut']+MZ['rxIn']:
        box('Fiber coupler',w(px((c0+c1)/2),.079,pz(row)),((c1-c0)*fx,.008,2.4*fz),coupler,role,0,angle)
    for j in range(6):box('Detail electrical trace',w(ex-ew/2-.8,ey,-.55+j*.22),(1.6,.01,.05),traceCu,role,.002,angle)
    # the fiber attach and every fiber: 16 transmit, 16 receive and the two laser fibers
    box('Glass fiber attach',w(pw/2+.2,.1,0),(.4,.4,pd-.2),glass,role,.01,angle)
    for rows,m,ry in [(MZ['txOut'],fiberTx,.1),(MZ['rxIn'],fiberRx,.14),(MZ['lasers'],fiberCw,.1)]:
        for row in rows: path('Detail fiber',[w(pw/2+.4,ry,pz(row)),w(pw/2+2.6,ry,pz(row))],.02,m,role)

for i,(e,tap) in enumerate(zip(BL['tiles'],BL['taps'])):
    x,z=e['x'],e['z'];out,tan=e['out'],e['tan'];angle=e['rot']
    mzm_tile(x,MY,z,1,angle,False)
    # A wide, evenly pitched bus (Reed, 10/02/2026, revised after review): each lane already at its own offset
    # leaving the ASIC's SerDes edge, spreading to full width by the tile's own inner edge, then straight into
    # the die to its driver or TIA cell (one trace per FR4 group, 16) -- the same points the native build draws
    # (engineBusWidth/engineBusPoint via link-layout.json's mzmBus).
    # (on the build-up layers' top since 12/12/2026: the top routing layer, where the tiles and the die land)
    for asic,entry,land in VAR['mzmBus'][i]:
        flat_trace(tuple(asic),tuple(entry),MZM_SUB[1]+.001,.025,'CPO_MZM_CONDUCTORS')
        flat_trace(tuple(entry),tuple(land),MZM_SUB[1]+.001,.025,'CPO_MZM_CONDUCTORS')
    routes=BL['fiberRoutes'][i]
    for points in routes['cable']:tube('Tile fiber cable',round_corners(points,radius=BL['cableBend'],steps=10),BL['cableR'],jacket,'CPO_MZM_FIBERS',10)
    for points in routes['fan']:tube('Tile fan-out fiber',points,.02,jacket,'CPO_MZM_FIBERS',5)   # already a sampled curve
    # beside the tile's cable, so bent as the cable is (side-geometry.js baillyFiberRoutes)
    for points in routes['cw']:tube('Tile cw fiber',round_corners(points,radius=BL['cableBend'],steps=10),.008,fiberCw,'CPO_MZM_FIBERS')
# the exploded tile, drawn at the detail scale (BAILLY.detail), on its own backing
DT=BL['detail']
box('Detail die backing',(DT['DX'],DT['DY']+DT['EY']-.155,DT['DZ']),(DIE['mzm']['L']*DT['s']+.15,.15,DIE['mzm']['W']*DT['s']+.12),ceramic,'CPO_MZM_DETAIL',.04)
mzm_tile(DT['DX'],DT['DY'],DT['DZ'],DT['s'],math.pi,True)
# The Broadcom reference system is air-cooled (Bailly release: "4RU system design with high-efficiency air
# cooling"): a finned heat sink, x-rayed like the ring package's cold plate, stands in for the plate.
box('Heat sink base',(0,4.2,0),(9.27,.14,9.27),sinkGhost,'CPO_MZM_HEATSINK',.03)
# Fins run front to back (along x, the front panel at +x), aligned with the system's airflow (design rule 4).
for k in range(15):
    box('Heat sink fin',(0,4.75,-4.2+k*.6),(9.0,.95,.05),sinkFin,'CPO_MZM_HEATSINK',0)
for x,m in [(-1.4,blue),(1.4,red)]:cylinder('Coolant pipe',(x,5.5,-4.2),.28,2.6,m,'CPO_COLDPLATE')

# The ring design's capacitors, underfill fillet and laser modules (carried from the film build), and its front panel.
exec((HERE/'cpo-film-parts.py').read_text(encoding='utf-8'))
exec((HERE/'cpo-mzm-parts.py').read_text(encoding='utf-8'))

# Bake and batch per semantic assembly/material. glTF converts Z-up to Y-up.
bpy.context.view_layer.update(); deps=bpy.context.evaluated_depsgraph_get()
for o in list(S.objects):
    if o.type=='MESH':
        baked=bpy.data.meshes.new_from_object(o.evaluated_get(deps)); o.modifiers.clear(); o.data=baked
# Only textured materials keep UVs; the rest export position + normal only.
for o in S.objects:
    if o.type=='MESH' and not any(m and m.name in UV_MATERIALS for m in o.data.materials):
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
for parent in groups.values():
    batches={}
    for o in list(parent.children):
        if o.type=='MESH': batches.setdefault(o.data.materials[0].name,[]).append(o)
    for matname,objects in batches.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects:o.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]; bpy.ops.object.join()
        bpy.context.object.name=parent.name+'__'+matname
# Every fiber runs in open air (second round, 12/27/2026: the pads under the edge connectors had been drawn across the laser
# fibers): each drawn fiber path, sampled every quarter of a millimetre, must clear the board, the package, its molded frame
# and the lids by its own radius. Left out: the runs inside the connector, the engine's fiber block and the laser exits.
from mathutils.bvhtree import BVHTree
def clear_paths(kind,paths,skip):
    trees=[]
    for g in ['CPO_BOARD','CPO_PACKAGE',*{'ring':['CPO_RING_PACKAGE','CPO_RETAINERS','CPO_OSA_LIDS','CPO_ELS'],'mzm':['CPO_MZM_PACKAGE','CPO_MZM_LID','CPO_MZM_LASERS']}[kind]]:
        for o in groups[g].children:
            if o.type!='MESH' or o.name.split('__')[1] in ('Laser glass','Engine cover frosted rim'): continue
            trees.append((o.name,BVHTree.FromPolygons([o.matrix_world@v.co for v in o.data.vertices],[tuple(f.vertices) for f in o.data.polygons])))
    worst={}; n=0
    for name,pts,r in paths:
        for a,b in zip(pts,pts[1:]):
            m=max(1,math.ceil(math.dist(a,b)/.025))
            for k in range(m):
                p=[a[j]+(b[j]-a[j])*k/m for j in range(3)]
                if skip(p): continue
                n+=1; q=Vector(world(p))
                for solid,t in trees:
                    hit=t.find_nearest(q,r*CM)
                    if hit[0] is not None: worst.setdefault((name.split(' ')[0],solid),[]).append([round(v,3) for v in p])
    print('IFX_CPO_FIBERS',kind,n,'points',len(paths),'paths','clear' if not worst else 'BLOCKED '+json.dumps({f'{k[0]} in {k[1]}':[len(v),v[:4]] for k,v in worst.items()}))
    return worst
_edge=lambda p:max(abs(p[0]),abs(p[2]))
_fp=[(f'laser {i}',round_corners(q,keep_cw,.4),.009) for i,r in enumerate(LAYOUT['fiberRoutes']) for q in r['cw']]
_fp+=[(f'data {i}',round_corners(q),.012) for i,r in enumerate(LAYOUT['fiberRoutes']) for w in ('tx','rx') for q in r[w]]+[(f'cable {i}',round_corners(q,radius=RP['cableBend'],steps=10),RP['cableR']) for i,r in enumerate(LAYOUT['fiberRoutes']) for q in r['cable']]
_bad=clear_paths('ring',_fp,lambda p:p[0]>7.12 and (p[1]>1.8 or p[0]>13.0) or _edge(p)<3.2)
_mp=[(f'laser {i}',round_corners(q,radius=BL['cableBend'],steps=10),.009) for i,r in enumerate(BL['fiberRoutes']) for q in r['cw']]+[(f'cable {i}',round_corners(q,radius=BL['cableBend'],steps=10),BL['cableR']) for i,r in enumerate(BL['fiberRoutes']) for q in r['cable']]
_badm=clear_paths('mzm',_mp,lambda p:p[0]>7.12 or _edge(p)<3.7)
assert not _bad and not _badm, 'a fiber runs through a solid part (IFX_CPO_FIBERS above)'
root=group('IFX_CPO_HARDWARE')
for o in groups.values():o.parent=root
root['ifx']=json.dumps({'version':8,'units':'m','coordinates':'gltf-root-rest','representative':True,
    'engineCount':len(LAYOUT['engines']),'subassemblyCount':len(LAYOUT['subassemblies']),
    'asicSubstrateCm':[2*SUBX,.1,2*SUBZ], 'asicDieCm':{k:[2*v[0],.1,2*v[1]] for k,v in DIES.items()}, 'socketInterposers':len(LAYOUT['subassemblies']), 'osaRectsCm':RP['osaRects'],
    'elsCount':len(RP['elsZ']), 'baillyLaserModules':len(BL['plsZ'])*len(BL['pls']['rows']), 'baillyCaps':len(BL['caps']), 'baillyStackCm':BL['stack'], 'ringDetailScale':RD['s'],
    'enginesCm':[[e['x'],1.65,e['z']] for e in LAYOUT['engines']],
    'scope':'all static physical geometry; runtime owns animated overlays, labels and selection guides',
    'physicalMeshes':'Blender authored', 'fiberRoutesCm':LAYOUT['fiberRoutes'], 'detailRingCount':8,'engineVariants':VARIANTS,'variantGroups':VIEW_GROUPS,'coolingGroups':{'ring':'CPO_COLDPLATE','mzm':'CPO_MZM_HEATSINK'},'baillyTiles':len(BL['tiles']),'baillyFiberRoutesCm':BL['fiberRoutes'],'txFibersPerEngine':8,'rxFibersPerEngine':8,'laserFibersPerEngine':2,
    'fiberCablesPerEngine':1,'mpoPorts':2*len(RP['mpoCells']),'lcPorts':sum(len(p) for p in BL['lcPorts'])})
out=pathlib.Path(HD) if HD else ROOT/'public/models/cpo-hardware.glb'; out.parent.mkdir(parents=True,exist_ok=True)
if not HD: bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'cpo-hardware.blend'))
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_extras=True,export_yup=True,export_cameras=False,export_lights=False)
# Quantize positions/normals (KHR_mesh_quantization, decoded natively by three's
# GLTFLoader; no decoder library needed). Extras, names and materials survive.
if SKIP_QUANTIZE:
    print('IFX_CPO_WARNING unquantized export (IFX_SKIP_QUANTIZE=1): about 4x larger; do not commit it')
else:
    subprocess.run([NPX,'-y','@gltf-transform/cli@4.5.1','quantize',str(out),str(out),
        '--quantize-position','16','--quantize-normal','10'], check=True, cwd=str(ROOT))
print('IFX_CPO_EXPORTED',out, out.stat().st_size)
