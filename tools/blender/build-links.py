"""Complete Blender-authored coherent/copper hardware with audited signal layout.
Native references carry the reviewed circuit geometry into Blender; this script
refines its manufactured surfaces and adds representative mechanical details.
Runtime Three.js owns only animated teaching flows, captions and interaction.
Run Blender headlessly: blender -b --python tools/blender/build-links.py
Author dimensions below in native centimetres; GLB is metres, Y-up after export.
"""
import bpy
import math
import sys
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path: sys.path.insert(0, str(HERE))
import osfp_parts

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'models'
OUT.mkdir(parents=True, exist_ok=True)

def mat(name, color, metallic, roughness, alpha=1):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, alpha)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, alpha)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Alpha'].default_value = alpha
    if alpha < 1: m.surface_render_method = 'DITHERED'
    return m

def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    return {
        'shell': mat('Satin die-cast nickel', (.31,.38,.44), .83, .3),
        'edge': mat('Machined edge highlights', (.58,.66,.71), .86, .23),
        'dark': mat('Recessed mechanical seams', (.028,.038,.05), .5, .44),
        'lid': mat('Satin nickel lifted cover', (.38,.46,.52), .82, .32),
        'fin': mat('Machined lifted fins', (.50,.58,.64), .84, .29),
        'ceramic': mat('Package ceramic', (.17,.22,.26), .18, .47),
        'seal': mat('Metallized package seal', (.45,.51,.52), .72, .31),
        'package': mat('Molded active package', (.026,.04,.053), .12, .39),
        'mark': mat('Laser etched identification', (.23,.29,.32), .5, .5),
        'pull': mat('Molded release pull tab', (.36,.43,.48), .08, .38),
        'boot': mat('Molded black cable boot', (.018,.023,.027), .05, .52),
    }

def xyz(pos):
    x,y,z = pos
    return (x*.01,-z*.01,y*.01)

def box(name, pos, size, material, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(pos))
    o = bpy.context.object; o.name = name
    x,y,z = size; o.dimensions = (x*.01,z*.01,y*.01)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    if bevel:
        b = o.modifiers.new('Manufactured edge radius', 'BEVEL'); b.width = min(bevel, min(size)*.42)*.01; b.segments = 3
        bpy.ops.object.modifier_apply(modifier=b.name)
        w = o.modifiers.new('Face weighted normals', 'WEIGHTED_NORMAL'); w.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier=w.name)
    for p in o.data.polygons: p.use_smooth = True
    return o

def reweight(o):
    # A boolean leaves smooth-shaded n-gons whose vertex normals lean toward
    # the side walls, which reads as a sloped frustum. Re-weight by face area.
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    w=o.modifiers.new('Face weighted normals','WEIGHTED_NORMAL');w.keep_sharp=True;w.weight=100
    bpy.ops.object.modifier_apply(modifier=w.name)

def screw(name, x, y, z, mats, r=.058):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=r*.01, depth=.019*.01, location=xyz((x,y,z)))
    o = bpy.context.object; o.name = name; o.data.materials.append(mats['edge'])
    b = o.modifiers.new('Head radius','BEVEL'); b.width=.006*.01; b.segments=2
    bpy.ops.object.modifier_apply(modifier=b.name)
    box(name+'_slot', (x,y+.010,z), (r*1.2,.002,r*.22), mats['dark'], .001)

# The coherent pluggable's OSFP shell and pull tab are imported from the pluggable module's own
# GLB, not authored a second time here -- see osfp_parts.import_module_shell, called from
# coherent() below (Reed, 10/02/2026, revised after review).

# Twinax and jacket by cable type (hardware audit 10/30/2026; per part 10/31/2026; one cable a head 12/12/2026; side-
# geometry.js COPPER_TWINAX, scene cm). Every head leaves in one cable of sixteen pairs, as single-cable 800G OSFP
# copper cables are built: the DAC and ACC at 30 AWG, 9.7 mm across (Volex's "16-pair" passive and active cables;
# NVIDIA's own MCP4Y10 and MCA4J80 split the sixteen into two 7.2 mm cables of eight, "2x8pairs", and the heads were
# drawn so until 12/12/2026); Credo's 800G OSFP AEC at 32 AWG, 6.8 mm across ("16P 32AWG", credo-clos-aec-800g-brief).
# k scales the pair section (insulation, foil, conductor) with the gauge; rings are the pack's [radius, pairs]; boot is
# the strain relief's radius where it leaves the backshell (representative).
TWINAX={'DAC':{'k':1.0,'rings':[(.32,10),(.17,6)],'jacket':.485,'boot':.545},'ACC':{'k':1.0,'rings':[(.32,10),(.17,6)],'jacket':.485,'boot':.545},
        'AEC':{'k':.0285/.036,'rings':[(.205,10),(.095,6)],'jacket':.34,'boot':.52}}

def boot_stations(jr, r0):
    # Tapered strain relief (representative: NVIDIA draws heat shrink over each cable behind the backshell), r0 at
    # the backshell's mouth, easing to the jacket over 12 mm with three flex-relief grooves, then the jacket itself to
    # the end of the cutaway. Each groove is a rounded trough (half a cosine) so it reads as molded, not machined.
    st=[(-4.55,r0),(-4.75,r0)]
    for k in range(3):
        zg=-5.0-k*.25; r=r0-(k+1)*(r0-jr-.04)/3.4
        for i in range(7):
            u=i/6;st.append((zg+.07-.14*u,r-.03*(1-math.cos(2*math.pi*u))/2))
    st+= [(-5.75,jr+.04),(-5.82,jr),(-6.0,jr)]
    return st

def cable_cutaway(name, cx, mats, tw=TWINAX['DAC'], r0=.46, jacket=None):
    # Lower half-shell of the boot and jacket: sectioned through the upper half
    # so the modeled conductors remain visible. Not transparent polymer. The
    # section faces carry their own lighter "cut" finish so the cut reads as
    # intentional.
    jr=tw['jacket']; stations=boot_stations(jr,r0)
    n=32;verts=[]
    for z,r in stations:
        t=.06 if r>jr+.02 else .05
        for radius in [r,r-t]:
            for i in range(n+1):
                a=math.pi+i*math.pi/n
                verts.append(xyz((cx+radius*math.cos(a),.9+radius*math.sin(a),z)))
    faces=[];cut=[];stride=2*(n+1)
    for j in range(len(stations)-1):
        for i in range(n):
            a=j*stride+i;b=a+stride
            faces.extend([(a,a+1,b+1,b),(a+n+1,b+n+1,b+n+2,a+n+2)])
        for i in [0,n]:
            a=j*stride+i;b=a+stride
            cut.append(len(faces));faces.append((a,b,b+n+1,a+n+1))
    for j in [0,len(stations)-1]:
        for i in range(n):
            a=j*stride+i;cut.append(len(faces));faces.append((a,a+n+1,a+n+2,a+1))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
    mesh.materials.append(mats['boot']);mesh.materials.append(mats['cut'])
    for f in cut:mesh.polygons[f].material_index=1
    # Recalculate outward normals on this closed, physically thick section.
    bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False)
    # one material per object: the export joins by first material
    bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
    for part in bpy.context.selected_objects:
        part.data.materials[0]=part.data.materials[part.data.polygons[0].material_index]
        for p in part.data.polygons:p.material_index=0;p.use_smooth=True
        while len(part.data.materials)>1:part.data.materials.pop(index=1)
    bpy.ops.object.select_all(action='DESELECT')
    # Beyond the cutaway the jacket is whole: a closed round cable whose cut
    # end faces the viewer, so the pairs run into the cable, not into air.
    bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=jr*.01,depth=.9*.01,location=xyz((cx,.9,-6.45)),rotation=(math.pi/2,0,0))
    j=bpy.context.object;j.name=name+' closed jacket';j.data.materials.append(jacket or mats['boot'])
    b=j.modifiers.new('Jacket edge','BEVEL');b.width=.0003;b.segments=3;b.limit_method='ANGLE'
    bpy.ops.object.modifier_apply(modifier=b.name)
    for p in j.data.polygons:p.use_smooth=len(p.vertices)<=4
    cable_end_section(name,cx,-6.9,mats,tw)
    # the cut end facing the cutaway, a hair proud of the cap
    bpy.ops.mesh.primitive_circle_add(vertices=40,radius=(jr-.02)*.01,fill_type='NGON',location=xyz((cx,.9,-5.994)),rotation=(math.pi/2,0,0))
    c=bpy.context.object;c.name=name+' jacket cut face';c.data.materials.append(mats['cut'])

def end_disc(name, cx, cy, z, rx, ry, material, n=24, inner=0):
    # A flat disc (or ring, with inner>0) facing the far end of the cable, -z.
    verts=[];faces=[]
    for i in range(n):
        a=2*math.pi*i/n
        verts.append(xyz((cx+rx*math.cos(a),cy+ry*math.sin(a),z)))
        if inner:verts.append(xyz((cx+inner*math.cos(a),cy+inner*math.sin(a),z)))
    if inner:
        for i in range(n):
            j=(i+1)%n;faces.append((2*j,2*j+1,2*i+1,2*i))
    else:faces.append(tuple(reversed(range(n))))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    if mesh.polygons[0].normal.y<0:mesh.flip_normals()     # Blender +Y is native -z
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);mesh.materials.append(material)
    return o

def ring_slots(rings):
    # side-geometry.js copperPackSlots: each ring's slots evenly round it from the transmit side, offset half a slot
    return [(r*math.cos((k+.5)*2*math.pi/n),r*math.sin((k+.5)*2*math.pi/n)) for r,n in rings for k in range(n)]

def cable_end_section(name, cx, z, mats, tw=TWINAX['DAC']):
    # The cable is cut short behind the boot. Its end shows the construction the
    # opened pairs already carry (representative layout): an overall shield
    # under the jacket, filler, and the pairs in their round pack (one ring of
    # eight, or the AEC's sixteen in two rings), each two insulated conductors
    # in an oval foil. Layers step 0.03 mm toward the viewer. Sizes follow the
    # cable type's gauge (TWINAX).
    cy=.9;k=tw['k'];d=.036*k;jr=tw['jacket']
    end_disc(name+' end filler',cx,cy,z-.003,jr-.025,jr-.025,mats['endfill'],40)
    end_disc(name+' end overall shield',cx,cy,z-.0045,jr-.045,jr-.045,mats['endfoil'],40,jr-.075)
    for dx,dy in ring_slots(tw['rings']):
        px=cx+dx;py=cy+dy
        end_disc(name+' end pair foil',px,py+.01*k,z-.006,.078*k,.062*k,mats['endfoil'],20)
        for ox in [-d,d]:
            end_disc(name+' end insulation',px+ox,py,z-.009,d*.92,d*.92,mats['endinsul'],14)
            end_disc(name+' end conductor',px+ox,py,z-.012,.013*k,.013*k,mats['endcu'],10)

def copper_pull(name, cx, mats, y0):
    # The release pull, black: OSFP MSA rev 5.22 sec. 3.8, Table 3-3 ("OSFP copper cables ... Black"). NVIDIA's
    # MCP4Y10 drawings put it on top, a flat lever from the metal body's front back over the backshell; drawn as a
    # 1.0 mm molded strap ending in a rounded grip (shape representative), lifted with the backshell's upper half.
    import bmesh
    outer=[(-.25,-3.1),(-.25,-4.45),(-.45,-4.7),(-.45,-5.15)]
    for k in range(9):
        a=math.pi+k*math.pi/8;outer.append((.45*math.cos(a),-5.15+.25*math.sin(a)))
    outer+=[(.45,-5.15),(.45,-4.7),(.25,-4.45),(.25,-3.1)]
    h=.1
    bm=bmesh.new()
    vb=[bm.verts.new(xyz((cx+u,y0,z))) for u,z in outer]
    face=bm.faces.new(vb)
    ext=bmesh.ops.extrude_face_region(bm,geom=[face])
    for v in [e for e in ext['geom'] if isinstance(e,bmesh.types.BMVert)]:v.co.z+=h*.01
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    mesh=bpy.data.meshes.new(name);bm.to_mesh(mesh);bm.free()
    o=bpy.data.objects.new(name+' tab',mesh);bpy.context.collection.objects.link(o);mesh.materials.append(mats['pull'])
    bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=o;o.select_set(True)
    b=o.modifiers.new('Molded edge','BEVEL');b.width=.00018;b.segments=2;b.limit_method='ANGLE'
    bpy.ops.object.modifier_apply(modifier=b.name)
    o.select_set(False)
    # debossed chevrons on the grip
    for k in range(3):
        for sgn in [-1,1]:
            bpy.ops.mesh.primitive_cube_add(size=1,location=xyz((cx+sgn*.12,y0+h-.004,-4.8-k*.15)))
            c=bpy.context.object;c.name=name+' grip chevron';c.dimensions=(.26*.01,.05*.01,.01*.01)
            c.rotation_euler=(0,0,sgn*math.radians(35));c.data.materials.append(mats['dark'])
            bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)

def annulus(name, center, outer, inner, depth, axis, material):
    # A real opening, never a solid cylinder laid across an optical/electrical path.
    verts=[]; n=40
    for d in [-depth/2,depth/2]:
        for r in [outer,inner]:
            for i in range(n):
                a=i*2*math.pi/n; u,v=r*math.cos(a),r*math.sin(a)
                p=(center[0]+d,center[1]+u,center[2]+v) if axis=='x' else (center[0]+u,center[1]+v,center[2]+d)
                verts.append(xyz(p))
    faces=[]
    for i in range(n):
        j=(i+1)%n
        faces += [(i,j,n+j,n+i),(2*n+j,2*n+i,3*n+i,3*n+j),(i,2*n+i,2*n+j,j),(n+j,3*n+j,3*n+i,n+i)]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);mesh.materials.append(material)
    return o

def internals(kind):
    source=ROOT/'tools'/'blender'/'references'/(kind+'-internals.glb')
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source))
    imported=[o for o in bpy.context.scene.objects if o not in before]
    for o in imported:
        if o.type!='MESH':continue
        world=o.matrix_world.copy();o.parent=None;o.matrix_world=world
        bpy.context.view_layer.objects.active=o
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.name=o.name.replace('REFERENCE_', 'BLENDER_')
        o['authoredStatic']=True
        # Sub-pixel edge radii refine box-built packages without moving any
        # conductor centerline or touching the active circuit topology.
        # Swept round conductors (copper twinax) are already smooth tubes: no bevel.
        swept=any(m and m.name.startswith(('Twinax','Tinned drain','Solder fillet')) for m in o.data.materials)
        # Copper traces, vias and gold pads are hundreds of flat boxes: the import leaves every face unwelded, so a
        # bevel finds no shared edge and changes nothing. Weld them and keep them flat-shaded, which exports each
        # box with a third fewer vertices and the same look.
        flat=kind=='copper' and any(m and (m.name.startswith('Gold contact pads') or m.name.startswith('Physical')) for m in o.data.materials)
        if flat:
            bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.remove_doubles(threshold=.0000005);bpy.ops.object.mode_set(mode='OBJECT')
            if o.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
            for p in o.data.polygons:p.use_smooth=False
        elif not swept:
            b=o.modifiers.new('Manufactured micro edge','BEVEL');b.width=.000015;b.segments=2;b.limit_method='ANGLE'
            bpy.ops.object.modifier_apply(modifier=b.name)
            w=o.modifiers.new('Weighted manufactured normals','WEIGHTED_NORMAL');w.keep_sharp=True
            bpy.ops.object.modifier_apply(modifier=w.name)
        else:
            # The reference arrives unindexed; weld its seams so the tubes shade smooth and export compact.
            bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.remove_doubles(threshold=.0000005);bpy.ops.object.mode_set(mode='OBJECT')
            for p in o.data.polygons:p.use_smooth=True
        for m in o.data.materials:
            if not m or not m.use_nodes:continue
            p=m.node_tree.nodes.get('Principled BSDF')
            if not p:continue
            c=p.inputs['Base Color'].default_value
            if m.name.startswith('Gold contact pads'):
                # Hard gold plating. Partly dielectric response keeps the gold legible where the
                # dark studio surround would otherwise mirror as black.
                p.inputs['Base Color'].default_value=(1.0,.72,.3,1);p.inputs['Metallic'].default_value=.72;p.inputs['Roughness'].default_value=.3
                continue
            # Solder mask has a restrained deep-green finish; signal metals and
            # the separately colored optical fibers retain their identity.
            if c[1]>c[0]*1.12 and c[1]>c[2]*1.05 and p.inputs['Metallic'].default_value<.3:
                p.inputs['Base Color'].default_value=(.009,.052,.037,c[3]);p.inputs['Roughness'].default_value=.39
            if c[0]>.45 and c[0]>c[1]*2.3 and c[1]>c[2]*2 and p.inputs['Metallic'].default_value>.9:
                # Exposed copper must remain legible in the passive DAC even
                # when no moving pulse happens to illuminate that route.
                p.inputs['Base Color'].default_value=(.68,.31,.13,c[3])
                p.inputs['Metallic'].default_value=.7;p.inputs['Roughness'].default_value=.38
    count=sum(1 for o in imported if o.type=='MESH')
    for o in imported:
        if o.type=='EMPTY' and not o.children:bpy.data.objects.remove(o,do_unlink=True)
    return count

def export(name, mats, footprint):
    # Merge by material: authored edge detail without hundreds of draw calls.
    def role(o):
        if 'lifted cover' in o.name:return 'cover'
        if 'release pull' in o.name:return 'pull'
        for prefix,part in [('Nano ITLA','itla'),('Modulator island','cdm'),('Receiver island','icr'),('Driver island','driver'),('TIA island','tia'),('ACC active','acc_chip'),('AEC active','aec_chip')]:
            if o.name.startswith(prefix):return part
        return 'base'
    for part in ['base','cover','pull','itla','cdm','icr','driver','tia','acc_chip','aec_chip']:
        for key,m in mats.items():
            objects = [o for o in bpy.context.scene.objects if o.type=='MESH' and o.data.materials and o.data.materials[0] == m and role(o) == part]
            if not objects: continue
            bpy.ops.object.select_all(action='DESELECT')
            for o in objects: o.select_set(True)
            bpy.context.view_layer.objects.active = objects[0]
            bpy.ops.object.join()
            bpy.context.object.name = name+'_'+part+'_'+key
    root = bpy.data.objects.new(name+'_metadata', None); bpy.context.collection.objects.link(root)
    root['ifxMechanical'] = True; root['units'] = 'm'; root['nativeFootprintCm'] = footprint
    root['basis'] = 'Representative mechanical detail; native teaching layout and signal geometry retained.'
    root['lidTreatment'] = 'Complete exploded overview; cover translated only along assembly normal. Runtime qualifies x-ray surfaces for readable internal paths.'
    root['pullTabBasis']='Representative release loop based on public exterior product photographs; excluded from shell footprint claim.'
    if name=='coherent-hardware':root['itlaEnvelopeCm']=[2.5,.65,1.56]
    root['staticGeometry']='All hardware meshes authored in Blender; imported audited circuit geometry refined without rerouting.'
    root['runtimeExceptions']='Animated teaching signals, caption sprites, hotspot/UI indicators, diagram textures and lighting.'
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'tools'/'blender'/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')), export_format='GLB', export_yup=True, export_extras=True, export_cameras=False, export_lights=False)
    print('EXPORTED', name, (OUT/(name+'.glb')).stat().st_size)

def by_source(name):
    return [o for o in bpy.context.scene.objects if o.type=='MESH' and o.get('sourceMesh')==name]

def refine_edges(o, width, segments=2):
    # glTF import splits every box face into its own vertices, so a bevel has
    # no connected edges to round. Weld first, then bevel at a real width.
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-7);bpy.ops.object.mode_set(mode='OBJECT')
    if o.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for mod in list(o.modifiers):o.modifiers.remove(mod)
    b=o.modifiers.new('Package edge radius','BEVEL');b.width=width*.01;b.segments=segments;b.limit_method='ANGLE';b.harden_normals=True
    bpy.ops.object.modifier_apply(modifier=b.name)
    w=o.modifiers.new('Package weighted normals','WEIGHTED_NORMAL');w.keep_sharp=True
    bpy.ops.object.modifier_apply(modifier=w.name)
    for p in o.data.polygons:p.use_smooth=True

# Coherent board layout (scene cm), matching src/scenes/side-coherent.js: the DSP,
# then the driver and TIA beside its line-side edge, then the optics, whose fiber
# ports face the laser and the LC end (OIF HB-CDM / micro-ICR / IC-TROSA: RF at
# the end facing the DSP, fibers at the opposite end).
# Native side-coherent.js layout (design review 10/01/2026): converters behind the power pad, DSP right after,
# shorter optics and the laser moved toward the host so the line fibers reach the LC with gentle bends.
# Hardware audit 10/30/2026: the body is an OSFP Type 1, 100.40 mm max (OSFP MSA Fig. 3-2), from the card end at X0 to the
# LC face at X1 (was 107.8 mm); the board ahead of the card was tightened to fit (side-coherent.js).
X0=-5.39; X1=4.65; DSPH=.75
DSPX=-3.20; ANALOGX=-1.89; OPTL=.80; OPTX=-1.34+OPTL/2; OPT_END=-1.34+OPTL; ITLAX=2.01; TAPX=.21; INDX=[-4.585,-4.245]; IND=.28

def coherent_board_detail(m):
    """Package and board detail on the imported audited layout (scene cm).
    Representative: no teardown gives package styles or passive placement."""
    T=1.35  # PCB top
    for name,width in [('Coherent DSP die',.008),('Coherent IQ modulator die',.008),('Coherent receiver die',.008),
                       ('Coherent driver package',.016),('Coherent TIA package',.016),('Coherent package substrates',.012),
                       ('Coherent inductors',.035),('Coherent PCB',.005)]:
        for o in by_source(name):refine_edges(o,width,3 if name=='Coherent inductors' else 2)
    m['tin']=mat('Tin-plated terminations',(.70,.71,.72),.9,.3)
    m['cap']=mat('Ceramic capacitor body',(.52,.44,.31),0,.55)
    m['epoxy']=mat('Dark underfill epoxy',(.03,.03,.035),0,.35)
    m['inp']=mat('Cleaved die edge',(.40,.43,.47),.55,.3)
    m['attach']=mat('Fiber attach glass',(.50,.60,.66),0,.12)
    m['gold']=mat('Gold bond pads',(1,.78,.35),1,.18)
    def cap(x,z,along_x=True,size=(.06,.03,.03),body='cap'):
        l,h,w=size;t=l*.2
        box('Board passive',(x,T+h/2,z),(l-2*t,h*.96,w*.96) if along_x else (w*.96,h*.96,l-2*t),m[body],0)
        for s in [-1,1]:
            p=(x+s*(l/2-t/2),T+h/2,z) if along_x else (x,T+h/2,z+s*(l/2-t/2))
            box('Board passive termination',p,(t,h,w) if along_x else (w,h,t),m['tin'],0)
    # DSP: lidless die, dark underfill skirt, decoupling ring, stiffener frame.
    dx=DSPX; S=T+.1  # substrate top
    for s in [-1,1]:
        box('DSP underfill fillet',(dx+s*.585,S+.011,0),(.02,.022,1.19),m['epoxy'],.004)
        box('DSP underfill fillet',(dx,S+.011,s*.585),(1.15,.022,.02),m['epoxy'],.004)
    # Die-edge signal banks (native dspTex and routing) stay clear of capacitors.
    banks=[(49+i*52)/512*1.15-.575 for i in range(4)]+[(301+i*52)/512*1.15-.575 for i in range(4)]
    for s in [-1,1]:
        box('DSP stiffener ring',(dx+s*(DSPH-.06),S+.02,0),(.08,.04,2*DSPH-.04),m['seal'],.01)
        box('DSP stiffener ring',(dx,S+.02,s*(DSPH-.06)),(2*DSPH-.2,.04,.08),m['seal'],.01)
    for i in range(10):
        u=-.6+i*.1333
        for s in [-1,1]:
            for x,z,ax in [(dx+s*(DSPH-.13),u,False),(dx+u,s*(DSPH-.13),True)]:
                if not ax and min(abs(u-b) for b in banks)<.045:continue
                l,h,w=.06,.03,.03;t=.012
                box('DSP decoupling capacitor',(x,S+h/2,z),(l-2*t,h*.96,w*.96) if ax else (w*.96,h*.96,l-2*t),m['cap'],0)
                for e in [-1,1]:
                    p=(x+e*(l/2-t/2),S+h/2,z) if ax else (x,S+h/2,z+e*(l/2-t/2))
                    box('DSP decoupling termination',p,(t,h,w) if ax else (w,h,t),m['tin'],0)
    # Driver and TIA: QFN-style tin lands round the package foot; the four RF
    # bond lands per side are the gold pads in the native layout.
    offs=[(58+k*46)/256*.66-.33 for k in range(4)]
    for cx,cz in [(ANALOGX,-.55),(ANALOGX,.55)]:
        for i in range(9):
            u=-.24+i*.06
            for s in [-1,1]:
                box('QFN land',(cx+u,1.4025,cz+s*.287),(.025,.005,.04),m['tin'],0)
                if min(abs(u-o) for o in offs)>.03:box('QFN land',(cx+s*.287,1.4025,cz+u),(.04,.005,.025),m['tin'],0)
    # Optical assemblies: cleaved die edge, ground-signal-ground pads on the RF
    # edge, and a glass fiber-attach block where each fiber meets the die.
    for cx,cz in [(OPTX,-.55),(OPTX,.55)]:
        for s in [-1,1]:
            box('Photonic die edge',(cx+s*(OPTL/2+.008),1.415,cz),(.016,.03,.676),m['inp'],.003)
            box('Photonic die edge',(cx,1.415,cz+s*.338),(OPTL+.032,.03,.016),m['inp'],.003)
        for o in offs:
            for g,wd in [(-.034,.018),(0,.014),(.034,.018)]:
                box('RF edge bond pad',(OPTX-OPTL/2+.035,1.4615,cz+o+g),(.04,.003,wd),m['gold'],0)
    # All four fiber ports are on the far (fiber) end: modulator carrier in and
    # light out, receiver signal and local oscillator in (offsets as iqTex/icrTex).
    for z in [-.55,-.55+.33-14/256*.66,.55,.55-.33+24/256*.66]:
        box('Fiber attach block',(OPT_END+.04,1.435,z),(.04,.07,.09),m['attach'],.005)
    # Hard gold on the card-edge pads and bond lands. Plated contacts are not
    # mirror-polished: roughness .55 keeps a gold sheen without the pads near
    # the key light blooming into a white patch in the card-edge close-up.
    for o in by_source('Coherent gold contacts'):
        for mt in o.data.materials:
            p=mt.node_tree.nodes.get('Principled BSDF')
            p.inputs['Base Color'].default_value=(.95,.74,.33,1);p.inputs['Metallic'].default_value=1;p.inputs['Roughness'].default_value=.55
    # Fused tap on a ceramic mount at the laser pigtail's height (1.68 cm), so the
    # pigtail runs straight in; fibers get a glossy acrylate coat.
    box('Fused tap mount',(TAPX,1.49,0),(.24,.28,.14),m['ceramic'],.01)
    for name in ['Coherent CW fiber','Coherent TX fiber','Coherent RX fiber']:
        for o in by_source(name):
            for mt in o.data.materials:
                p=mt.node_tree.nodes.get('Principled BSDF')
                c=p.inputs['Base Color'].default_value;p.inputs['Base Color'].default_value=(c[0],c[1],c[2],1)
                p.inputs['Alpha'].default_value=1;p.inputs['Roughness'].default_value=.25
    # Inductors: silver end terminations on the rounded molded bodies.
    for i in range(4):
        x=INDX[i%2];z=-.22 if i<2 else .22
        for s in [-1,1]:box('Inductor termination',(x+s*(IND/2-.012),T+.113,z),(.03,.226,IND-.04),m['tin'],.006)
    # Representative passives and two small controller/PMIC packages, placed
    # clear of every native trace, fiber and animated feed.
    for x,z,l in [(TAPX,.5,.22),(INDX[0]-.32,0,.2)]:
        box('Board QFN controller',(x,T+.03,z),(l,.06,l),m['package'],.012)
        for i in range(5):
            u=-l/2+.04+i*(l-.08)/4
            for s in [-1,1]:
                box('Board QFN land',(x+u,T+.002,z+s*(l/2+.012)),(.018,.004,.03),m['tin'],0)
                box('Board QFN land',(x+s*(l/2+.012),T+.002,z+u),(.03,.004,.018),m['tin'],0)
    # Clear of every native trace, fiber, port and animated feed in the new order.
    # Decoupling beside the centre power channel (z = -0.02), never on it or on its branches.
    for z in [-.12,.12]:
        for dx in [-.15,.15]:cap(ANALOGX+dx,z,False);cap(OPTX+dx*1.4,z,False)
    # (no capacitors between the converters and the DSP: the host lanes jog across that strip to the DSP's balls)
    for s in [-1,1]:
        cap(INDX[0]-.345,s*.22,False)
    for x in [TAPX-.3,TAPX+.4]:cap(x,.5,False)

def tube(name, x0, x1, y, z, r, material, n=24, inner=0):
    # A cylinder (or open tube when inner>0) along +x, in scene cm.
    if inner:return annulus(name,((x0+x1)/2,y,z),r,inner,x1-x0,'x',material)
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r*.01,depth=(x1-x0)*.01,location=xyz(((x0+x1)/2,y,z)),rotation=(0,math.pi/2,0))
    o=bpy.context.object;o.name=name;o.data.materials.append(material)
    for p in o.data.polygons:p.use_smooth=len(p.vertices)==4
    return o

def duplex_lc_receptacle(m):
    # One molded duplex LC receptacle at the module front: two square bores
    # with a stepped mouth and a latch-key slot, a zirconia split sleeve and a
    # ferrule stub face inside each, on a bracket under the board end. The
    # media interface is a duplex LC connector (Cisco 800G ZR/ZR+ datasheet);
    # body styling, sizes and the 6 mm port pitch here are representative.
    m['lcbody']=mat('Molded LC receptacle body',(.055,.06,.066),0,.5)
    m['zirconia']=mat('Zirconia ferrule sleeve',(.86,.85,.80),0,.35)
    x0,x1,y,h,hw=X1-.61,X1-.03,1.65,.8,.61
    body=box('LC receptacle body',((x0+x1)/2,y,0),(x1-x0,h,2*hw),m['lcbody'],.03)
    cuts=[]
    for z in [-.3,.3]:
        cuts.append(box('cut',(x1-.21,y,z),(.46,.46,.46),m['lcbody'],0))         # bore, 4.2 mm deep
        cuts.append(box('cut',(x1,y,z),(.1,.53,.53),m['lcbody'],0))              # stepped mouth
        cuts.append(box('cut',(x1-.06,y+.25,z),(.2,.1,.16),m['lcbody'],0))       # latch-key slot
    for c in cuts:
        mod=body.modifiers.new('Port','BOOLEAN');mod.operation='DIFFERENCE';mod.object=c
        bpy.context.view_layer.objects.active=body;bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(c,do_unlink=True)
    reweight(body)
    for z in [-.3,.3]:
        tube('LC split sleeve',x1-.43,x1-.16,y,z,.085,m['zirconia'],32,.0625)
        tube('LC ferrule stub',x1-.43,x1-.20,y,z,.0625,m['zirconia'],24)
        tube('LC fiber strain relief',x0-.08,x0+.005,y,z,.045,m['boot'],16)
    box('LC receptacle bracket',(x1-.53,1.23,0),(1.06,.04,1.3),m['edge'],.008)
    for z in [-.45,.45]:screw('LC bracket screw',x1-.70,1.25,z,m,.04)

def dsp_gap_pad(m, lid_y=3.4, lid_half=.045):
    # The native layout carries a loose pad halfway between board and lid.
    # Replace it with a lid-mounted stack that travels with the cover: a
    # machined pedestal under the lid over the DSP, then a soft gap pad.
    # Representative: pedestal-plus-TIM has no module-specific source.
    for o in list(bpy.context.scene.objects):
        if o.get('sourceMesh')=='Coherent DSP thermal pad':bpy.data.objects.remove(o,do_unlink=True)
    m['gap']=mat('Soft thermal gap pad',(.30,.25,.29),0,.82)
    x=DSPX; under=lid_y-lid_half
    box('OSFP lifted cover DSP pedestal',(x,under-.075,0),(1.46,.15,1.46),m['lid'],.03)
    pad=box('OSFP lifted cover thermal gap pad',(x,under-.15-.06,0),(1.3,.12,1.3),m['gap'],.04)
    pad['sourceMesh']='Coherent DSP thermal pad'

def cut_away(target, cutters):
    for c in cutters:
        mod=target.modifiers.new('Cast pocket','BOOLEAN');mod.operation='DIFFERENCE';mod.object=c
        bpy.context.view_layer.objects.active=target;bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(c,do_unlink=True)
    reweight(target)

def coherent():
    m=reset(); L=X1-X0; XC=(X0+X1)/2; W=2.258
    # A die-cast lower case: satin cast finish, rougher than the machined edges.
    m['shell']=mat('Die-cast lower case',(.34,.39,.44),.8,.42)
    tray=box('OSFP lower tray', (XC,0,0), (L,.12,W), m['shell'], .045)
    # Shallow (0.4 mm) cast pockets between stiffening webs replace flat ribs.
    webs=[X0+.39+k*(L-.74)/7 for k in range(8)]
    cut_away(tray,[box('cut',((a+b)/2,.06,0),(b-a-.16,.08,W-.46),m['shell'],0) for a,b in zip(webs,webs[1:])])
    for s in [-1,1]:
        z=s*(W/2-.05)
        wall=box('Folded shell wall',(XC,.3,z),(L,.55,.1),m['shell'],.03)
        # Latch pockets sit on the outer faces of the side walls.
        cut_away(wall,[box('cut',(x,.3,s*W/2),(.4,.16,.04),m['shell'],0) for x in [-3.7,-.8,1.8]])
        box('Machined lip',(XC,.575,z),(L-.08,.025,.07),m['edge'],.009)
        box('Longitudinal rebate',(XC,.16,s*(W/2-.105)),(L-.3,.04,.022),m['dark'],.006)
        # Forward stop: the side walls rise to 7 mm above the module bottom
        # near the nose (OSFP MSA Rev 5.0 sec. 3.2); its position is representative.
        box('Forward stop wall',(-4.7,.295,z),(1.0,.71,.1),m['shell'],.03)
        # Fixing bosses are cast into the walls; captive screws clamp the cover.
        for x in [-4.95,-2.8,-.65,1.3,X1-.44]:
            box('Cast fixing boss',(x,.3,s*.93),(.23,.5,.2),m['shell'],.03)
            screw('Captive fastener',x,.56,s*.93,m)
        # Front bulkhead pillars and sill frame the LC receptacle opening.
        box('Front bulkhead',(X1-.14,.305,s*.855),(.1,.49,.35),m['shell'],.02)
    box('Front bulkhead sill',(X1-.14,.13,0),(.1,.14,1.36),m['shell'],.02)
    # Research-sized nano-ITLA case, not a claimed teardown of any named 800ZR.
    # Everything in the itla semantic group stays within 25 x 15.6 x 6.5 mm.
    ix=ITLAX; y0=1.35
    m['itla']=mat('Nano ITLA nickel case',(.40,.42,.45),.85,.36)
    m['itlalid']=mat('Nano ITLA seam-welded lid',(.47,.50,.53),.85,.33)
    m['kovar']=mat('Kovar fiber feedthrough',(.52,.50,.46),.9,.3)
    m['buffer']=mat('Tight-buffered PM fiber',(.92,.88,.78),0,.4)
    m['flex']=mat('Polyimide flex tail',(.62,.34,.06),0,.45)
    box('Nano ITLA body',(ix,y0+.29,0),(2.5,.58,1.56),m['itla'],.027)
    box('Nano ITLA gasket',(ix,y0+.586,0),(2.47,.018,1.53),m['dark'],.016)
    # A flat seam-welded lid (small edge break, not a frustum) with a raised
    # weld bead just inside its edge. The bead top is the 6.5 mm envelope.
    cap = box('Nano ITLA welded lid',(ix,1.967,0),(2.5,.046,1.56),m['itlalid'],.005)
    for s_ in [-1,1]:
        box('Nano ITLA seam weld',(ix,1.995,s_*(.78-.036)),(2.5-.06,.01,.012),m['itlalid'],.004)
        box('Nano ITLA seam weld',(ix+s_*(1.25-.036),1.995,0),(.012,.01,1.56-.084),m['itlalid'],.004)
    # A real identification recess cut into the lid, holding a flat label.
    cut = box('Temporary label pocket',(ix-.05,1.987,0),(1.68,.012,.70),m['shell'],.014)
    pocket = cap.modifiers.new('Recessed identification pocket','BOOLEAN'); pocket.operation='DIFFERENCE'; pocket.object=cut
    bpy.context.view_layer.objects.active=cap; bpy.ops.object.modifier_apply(modifier=pocket.name)
    bpy.data.objects.remove(cut,do_unlink=True)
    reweight(cap)
    # A matte printed label in the recess: a polished metal floor here caught a
    # glassy specular hotspot. Ink bars are printed on it.
    m['label']=mat('Matte identification label',(.40,.42,.43),0,.82)
    box('Nano ITLA label recess',(ix-.05,1.982,0),(1.65,.002,.67),m['label'],0)
    for j,w in enumerate([.018,.03,.014,.035,.02,.014,.026,.02,.038,.015,.025]):
        box('Nano ITLA identification bar',(ix-.65+j*.065,1.9835,.13),(w,.001,.20),m['mark'],0)
    for x in [ix-1.11,ix+1.11]:
        for z in [-.64,.64]:screw('Nano ITLA flush fastener',x,1.978,z,m,.046)
    # Output: a Kovar feedthrough snout, black strain-relief boot and a
    # tight-buffered PANDA fiber pigtail on the host-facing end, running straight
    # back to the tap; a polyimide flex tail on the fiber-facing end to a
    # board-to-board receptacle (a nano-ITLA vendor page lists a PANDA fiber
    # pigtail and a Molex board connector; which end carries which is drawn).
    ox=ix-1.25; oy=1.68
    tube('ITLA pigtail feedthrough snout',ox-.25,ox+.01,oy,0,.08,m['kovar'],24)
    tube('ITLA pigtail strain relief boot',ox-.4,ox-.25,oy,0,.06,m['boot'],20)
    hx=ix+1.25
    box('ITLA flex tail riser',(hx+.012,1.53,0),(.015,.34,.5),m['flex'],0)
    box('ITLA flex tail run',(hx+.053,1.362,0),(.095,.015,.5),m['flex'],0)
    box('ITLA board-to-board receptacle',(hx+.15,1.39,0),(.1,.08,.56),m['package'],.01)
    # Four independent board footprints: closed electronic packages are imported
    # with marked tops; optical assemblies remain open for the photonic schematic.
    for name,cx,cz,length,width in [
        ('Modulator island',OPTX,-.55,OPTL+.08,.72),
        ('Driver island',ANALOGX,-.55,.61,.61),
        ('Receiver island',OPTX,.55,OPTL+.08,.72),
        ('TIA island',ANALOGX,.55,.61,.61)]:
        box(name+' carrier',(cx,1.375,cz),(length,.05,width),m['ceramic'],.012)
    duplex_lc_receptacle(m)
    # The shell and pull tab: the pluggable module's own '04_COVER'/'05_PULL_TAB' (Reed's call:
    # the finned shell with its flat label section, and its rectangular tab, are correct as
    # drawn there), imported rather than authored a second time, recolored white (OSFP MSA rev
    # 5.22 sec. 3.8, Table 3-3: no coherent row, nearest entry is 1550 nm up to 80 km). Lifted a
    # little higher than the module's own gap so its end band clears the driver/TIA sightlines
    # from the package overview camera (side-hardware-blender.test.ts).
    LID_Y=3.7
    osfp_parts.import_module_shell(OUT/'osfp-module-runtime.glb', 0, LID_Y, m, (.80, .81, .80), 'white (coherent, no MSA row)', length=L)
    internals('coherent')
    coherent_board_detail(m)
    dsp_gap_pad(m, lid_y=LID_Y)
    export('coherent-hardware',m,[L,W])

# ---------- the copper heads: OSFP plugs (10/31/2026; one cable a head 12/12/2026) ----------
# Not used since 12/26/2026: tools/blender/copper-cable-kit.py draws the three plugs whole, at true length. Kept for its record;
# do not put its copper file at public/models/copper-hardware.glb, whose mesh names the page no longer reads.
# Scene cm, as side-geometry.js (OSFP_HEAD, COPPER_CARD): x across, y up, z along the head (host at +z). The shell
# follows the OSFP MSA rev 5.22 (osfp-msa) and NVIDIA's MCP4Y10 drawings (nvidia-mcp4y10-specs): 22.58 mm wide,
# 13.00 mm tall finned and 9.50 mm flat; the forward stop (the bottom case's wall faces) 9.62 mm from the back, 3.92 mm
# on the flat top (an OSFP-RHS, sec. 12.2); behind it only the bottom sled (1.00 mm max., Fig. 3-8) and the top guard,
# its underside 8.20 mm up; the open-top fin field of MSA Fig. 3-20 (six 1.00 mm fins at 2.90 mm between 1.64 mm
# walls, 3.80 mm slots, the 2.0 mm rear lead-in), as the pluggable module draws it (reshape-module-shell.py). NVIDIA's
# metal body is 100.0 mm and its black backshell runs to 138.40 mm, 22.80 mm wide: the body is drawn 60 mm and the
# backshell 11.5 mm, shortened for the diagram, and 14.0 mm tall, which takes the 9.7 mm cable's ferrule and boot
# (representative; 12.4 mm until 12/12/2026, over two 7.2 mm cables); the cover and the backshell's upper half are
# lifted for inspection. The DAC end is the flat-top version (MCP4Y10 -FLT), the ACC and AEC ends finned.
OSFP_W=2.258; BACK=2.6; FRONT=-3.4; GUARD=.82; PLATE=.63; WALL_H=.555; LIFT=1.465
STOP={'finned':.962,'flat':.392}; HEIGHT={'finned':1.3,'flat':.95}
TOPS={'DAC':'flat','ACC':'finned','AEC':'finned'}
FIN_C=[-.725,-.435,-.145,.145,.435,.725]; FIN=.1; HS_WALL=.164; SLOT_FLOOR=1.3-.38; LEAD_X,LEAD_DROP=1.15,.2; FIN_END=-2.5
FLAT_RISE,FLAT_NOSE=-2.55,1.25          # the flat top's raised front, scaled from NVIDIA's flat-top side view (not dimensioned)
BACKSHELL=(-3.4,-4.55); BACKSHELL_W=2.28; BACKSHELL_R=.70
CARD_TOP=.95
# Shut (the site closes the plug: side-links-blender.js CLOSE), the card's mid-plane sits 3.90 mm above the plug's bottom
# (OSFP MSA Fig. 3-8), so the 1.0 mm card spans 3.4 to 4.4 mm and rests on the bottom case's bosses. Just ahead of the
# forward stop each shell half carries a wall across the mouth, to 0.1 mm under the seated card and 0.15 mm over it, so the
# shut plug is closed round its card as a module's die-cast halves are; how a given plug holds its card is not published
# (representative). MOUTH_WALL: the walls' two faces, this far ahead of the stop, clear of the ID memory on the card.
CARD_SEAT=.39; CARD_T=.1; MOUTH_WALL=(.13,.05); SHUT=1.45

def extrude_zy(name, prof, x0, x1, material, bevel=.006):
    # A side profile [(z, y), ...] extruded across x from x0 to x1: one closed prism, normals outward.
    import bmesh
    n=len(prof)
    verts=[xyz((x0,y,z)) for z,y in prof]+[xyz((x1,y,z)) for z,y in prof]
    faces=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)]
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);me.materials.append(material)
    if bevel:
        bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=o;o.select_set(True)
        b=o.modifiers.new('Die-cast edge radius','BEVEL');b.width=bevel*.01;b.segments=2;b.limit_method='ANGLE'
        bpy.ops.object.modifier_apply(modifier=b.name)
        w=o.modifiers.new('Face weighted normals','WEIGHTED_NORMAL');w.keep_sharp=True
        bpy.ops.object.modifier_apply(modifier=w.name)
        o.select_set(False)
    return o

def osfp_lower_case(kind, x, top, m):
    # The die-cast bottom case: floor and side walls from the forward stop to the front, the walls' rear faces being
    # the stop (OSFP MSA Fig. 3-10); behind the stop only the sled under the card, its back edge chamfered (C0.4).
    stop=BACK-STOP[top]
    loft_u(kind+' OSFP bottom case',x,[(stop,OSFP_W,WALL_H),(FRONT,OSFP_W,WALL_H)],0,.1,.1,m['shell'])
    extrude_zy(kind+' OSFP bottom sled',[(BACK,0),(BACK,.06),(BACK-.04,.1),(stop+.01,.1),(stop+.01,0)],x-OSFP_W/2+.02,x+OSFP_W/2-.02,m['shell'])
    for s_ in [-1,1]:
        box(kind+' forward stop face',(x+s_*(OSFP_W/2-.05),WALL_H/2+.03,stop+.003),(.1,WALL_H-.08,.006),m['edge'],.002)
        # a latch pocket on each wall's outer face (OSFP MSA Figs. 3-26 to 3-28; position representative)
        box(kind+' latch pocket',(x+s_*(OSFP_W/2+.001),.3,stop-2.0),(.012,.16,.5),m['dark'],0)
        box(kind+' wall lip',(x+s_*(OSFP_W/2-.05),WALL_H+.006,(stop+FRONT)/2),(.07,.012,stop-FRONT-.1),m['edge'],.004)
        box(kind+' parting groove',(x+s_*(OSFP_W/2-.004),WALL_H-.06,(stop+FRONT)/2),(.014,.018,stop-FRONT-.2),m['dark'],0)
    # card standoffs, floor ribs and fasteners (representative)
    for s_ in [-1,1]:
        for dz in [-1.0,1.0]:
            # the bosses stand to the seated card's underside (3.4 mm)
            seat=CARD_SEAT-CARD_T/2
            bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.075*.01,depth=(seat-.1)*.01,location=xyz((x+s_*.75,(seat+.1)/2,dz)))
            o=bpy.context.object;o.name=kind+' card boss';o.data.materials.append(m['shell'])
            box(kind+' boss insert',(x+s_*.75,seat+.001,dz),(.06,.006,.06),m['dark'],0)
        for dz in [-2.4,.2]:
            screw(kind+' fastener',x+s_*.42,.1+.0095,dz,m,.06)
    for dz in [-2.8,-1.6,-.4,.6]:
        box(kind+' tray rib',(x,.108,dz),(OSFP_W-.36,.02,.06),m['edge'],.006)
    # the mouth wall under the card, from the floor to 0.1 mm under the seated card, let into both side walls
    y0,y1=.095,CARD_SEAT-CARD_T/2-.01
    box(kind+' mouth wall lower',(x,(y0+y1)/2,stop-(MOUTH_WALL[0]+MOUTH_WALL[1])/2),(OSFP_W-.2+.01,y1-y0,MOUTH_WALL[0]-MOUTH_WALL[1]),m['shell'],.004)

def osfp_cover(kind, x, top, m):
    # The cover, lifted straight up for inspection: the finned open-top heat sink (switch end) or the flat top.
    stop=BACK-STOP[top]; n=kind+' lifted cover'; hw=OSFP_W/2
    lift=lambda prof:[(z,y+LIFT) for z,y in prof]
    if top=='finned':
        H=HEIGHT['finned']
        wall=[(BACK,GUARD),(stop,GUARD),(stop,PLATE),(FRONT,PLATE),(FRONT,H),(BACK-LEAD_X,H),(BACK,H-LEAD_DROP)]
        for s_ in [-1,1]:
            lo,hi=sorted([s_*(hw-HS_WALL),s_*hw]);extrude_zy(n+' heat sink wall',lift(wall),x+lo,x+hi,m['lid'])
        fin=[(BACK,SLOT_FLOOR-.01),(FIN_END,SLOT_FLOOR-.01),(FIN_END,H),(BACK-LEAD_X,H),(BACK,H-LEAD_DROP)]
        for c in FIN_C:extrude_zy(n+' heat sink fin',lift(fin),x+c-FIN/2,x+c+FIN/2,m['lid'],.004)
        base=[(BACK,GUARD),(stop,GUARD),(stop,PLATE),(FRONT,PLATE),(FRONT,SLOT_FLOOR),(BACK,SLOT_FLOOR)]
        extrude_zy(n+' heat sink base',lift(base),x-(hw-HS_WALL)-.0001,x+(hw-HS_WALL)+.0001,m['lid'])
        # past the fin field a flat front plate, flush with the fin tops, with two screws (NVIDIA's finned twin-port
        # drawings end the fins short of the backshell); the class label prints on it
        extrude_zy(n+' front plate',lift([(FIN_END+.02,SLOT_FLOOR-.01),(FRONT,SLOT_FLOOR-.01),(FRONT,H),(FIN_END+.02,H)]),x-(hw-HS_WALL)-.0001,x+(hw-HS_WALL)+.0001,m['lid'])
        for s_ in [-1,1]:screw(n+' screw',x+s_*.78,H+LIFT+.0095,FRONT+.28,m,.05)
    else:
        H=HEIGHT['flat']
        prof=[(BACK,GUARD),(BACK,H-.08),(BACK-.15,H),(FLAT_RISE+.25,H),(FLAT_RISE,FLAT_NOSE),(FRONT+.04,FLAT_NOSE),(FRONT,FLAT_NOSE-.04),(FRONT,PLATE),(stop,PLATE),(stop,GUARD)]
        extrude_zy(n+' flat top',lift(prof),x-hw,x+hw,m['lid'])
    # the skirt band along the cover's lower sides, from the stop forward (as the pluggable module's)
    for s_ in [-1,1]:box(n+' skirt band',(x+s_*(hw-.015),.605+LIFT,(stop+FRONT)/2),(.03,.14,stop-FRONT),m['edge'],.004)
    # the mouth wall over the card, hanging from the cover's underside between the bottom case's walls: shut (the cover
    # comes down SHUT, 0.15 mm short of LIFT) it ends 0.15 mm over the seated card
    y0,y1=CARD_SEAT+CARD_T/2+.015-(LIFT-SHUT),PLATE+.005
    box(n+' mouth wall upper',(x,(y0+y1)/2+LIFT,stop-(MOUTH_WALL[0]+MOUTH_WALL[1])/2),(OSFP_W-.2-.01,y1-y0,MOUTH_WALL[0]-MOUTH_WALL[1]),m['lid'],.004)

def saddle_wall(name, x, half, y0, y1, seat, z0, z1, material):
    # A wall across a backshell half's end, standing on the parting plane y0 and reaching y1, with a half-round seat of
    # radius `seat` over the cable on the head's centre line. One closed prism from z0 to z1.
    import bmesh
    n=24;outline=[(x+half,y0),(x+half,y1),(x-half,y1),(x-half,y0)]+[(x+seat*math.cos(math.pi-k*math.pi/n),y0+seat*math.sin(math.pi-k*math.pi/n)) for k in range(n+1)]
    bm=bmesh.new()
    face=bm.faces.new([bm.verts.new(xyz((u,v,z0))) for u,v in outline])
    ext=bmesh.ops.extrude_face_region(bm,geom=[face])
    for vert in [e for e in ext['geom'] if isinstance(e,bmesh.types.BMVert)]:vert.co.y+=-(z1-z0)*.01     # Blender +Y is native -z
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    mesh=bpy.data.meshes.new(name);bm.to_mesh(mesh);bm.free()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);mesh.materials.append(material)
    return o

def osfp_backshell(kind, x, m, tw):
    # The black molded backshell where the cable leaves (NVIDIA: 22.80 mm wide), sectioned like the boots: its lower
    # half in place, its upper half lifted with the cover. The lighter strips are the section's cut faces.
    z0,z1=BACKSHELL;w=BACKSHELL_W;r=BACKSHELL_R
    loft_u(kind+' backshell lower half',x,[(z0,w,r),(z1,w,r)],.9-r,.08,.08,m['backshell'],bevel=.03)
    for s_ in [-1,1]:box(kind+' backshell section',(x+s_*(w/2-.04),.9+.002,(z0+z1)/2),(.08,.004,z0-z1-.02),m['cut'],0)
    loft_u(kind+' lifted cover backshell upper half',x,[(z0,w,r),(z1,w,r)],.9+LIFT,.08,.08,m['backshell'],flip=True,bevel=.03)
    # The upper half's two end walls (12/12/2026, Reed: closed, the plugs "don't look entirely enclosed"): until then it
    # was a channel open at both ends, so the closed plug showed its ferrule over the metal body and round the boot.
    # The front wall saddles the cable's overall wrap where it comes out of the body, the rear wall the boot's neck
    # (the lower half's rear wall is the parts kit's). Let 0.05 mm into the half's walls and roof: no light gap.
    half,roof=w/2-.08+.005,.9+LIFT+r-.08+.005
    saddle_wall(kind+' lifted cover backshell front wall',x,half,.9+LIFT,roof,tw['jacket']-.04,z0-.002,z0-.082,m['backshell'])
    saddle_wall(kind+' lifted cover backshell rear wall',x,half,.9+LIFT,roof,tw['boot']+.003,z1+.082,z1+.002,m['backshell'])

def copper_active_package(kind, x, zc, m):
    # Package styles are representative (no teardown of a named cable is
    # public): the AEC retimer as a lidded flip-chip BGA with decoupling
    # capacitors, spanning the eight lanes each way that reach it; the ACC
    # redriver as a leaded QFN over the receive half. Marks are quiet
    # laser-etch bars and a pin-1 dot; the UI caption carries the function.
    top=CARD_TOP
    if kind=='ACC':
        cx,cw,cd,h=x-.555,.74,.6,.085
        box('ACC active QFN body',(cx,top+h/2-.001,zc),(cw-.05,h,cd-.05),m['package'],.012)
        for i in range(10):
            t=(i-4.5)*.062
            for s in [-1,1]:
                box('ACC active QFN lead',(cx+t,top+.005,zc+s*(cd/2-.03)),(.026,.012,.05),m['lead'],0)
        for i in range(8):
            t=(i-3.5)*.062
            for s in [-1,1]:
                box('ACC active QFN lead',(cx+s*(cw/2-.03),top+.005,zc+t),(.05,.012,.026),m['lead'],0)
        box('ACC active pin one mark',(cx-cw/2+.1,top+h+.0006,zc+cd/2-.1),(.045,.001,.045),m['etch'],.02)
        for j,w in enumerate([.16,.11,.2]):
            box('ACC active laser etch',(cx-.02,top+h+.0006,zc-.1+j*.075),(w,.001,.022),m['etch'],0)
        return
    cx,cw,cd=x,1.84,.95
    sub=.1; lw,ld,lh=1.5,.72,.07
    box('AEC active BGA shadow',(cx,top+.011,zc),(cw-.06,.024,cd-.06),m['dark'],.004)
    box('AEC active FCBGA substrate',(cx,top+.024+sub/2,zc),(cw,sub,cd),m['substrate'],.01)
    y=top+.024+sub
    box('AEC active nickel lid',(cx,y+lh/2,zc),(lw,lh,ld),m['nickel'],.02)
    box('AEC active lid sealant',(cx,y+.004,zc),(lw+.025,.008,ld+.025),m['dark'],.003)
    for j,w in enumerate([.3,.2,.36]):
        box('AEC active laser etch',(cx-.15,y+lh+.0006,zc-.12+j*.09),(w,.001,.03),m['etch'],0)
    box('AEC active pin one mark',(cx-lw/2+.09,y+lh+.0006,zc+ld/2-.09),(.05,.001,.05),m['etch'],.025)
    # 0201-size decoupling capacitors on the substrate margin (0.6 x 0.3 mm).
    for i in range(9):
        t=(i-4)*.17
        for s in [-1,1]:
            copper_cap('AEC active decoupling',cx+t,y,zc+s*(ld/2+.06),True,m)
    for i in range(3):
        t=(i-1)*.2
        for s in [-1,1]:
            copper_cap('AEC active decoupling',cx+s*(lw/2+.1),y,zc+t,False,m)

def copper_card_detail(kind, x, zc, m):
    # Paddle-card finish (representative): the ID memory as a leaded SOT-23-
    # class package, the AEC's molded power inductors with end terminations,
    # ground stitching vias between the pairs and plain silkscreen outlines and
    # reference designators (no logos). Positions match the native layout.
    top=CARD_TOP
    ez=zc+1.95
    box(kind+' ID memory body',(x,top+.045,ez),(.15,.08,.26),m['package'],.012)
    for s in [-1,1]:
        for dz in ([-.09,0,.09] if s<0 else [-.09,.09]):
            box(kind+' ID memory lead',(x+s*.095,top+.005,ez+dz),(.04,.012,.035),m['lead'],0)
    box(kind+' ID memory pin one',(x-.045,top+.0855,ez+.09),(.025,.001,.025),m['etch'],0)
    silk_outline(kind+' silkscreen',x,ez,.2,.34,m)
    if kind=='AEC':
        for i in range(3):
            iz=zc+.78+i*.26
            box(kind+' power inductor body',(x,top+.079,iz),(.2,.16,.17),m['inductor'],.02)
            for s in [-1,1]:
                box(kind+' power inductor termination',(x,top+.059,iz+s*.09),(.18,.12,.022),m['lead'],.006)
    # ground stitching vias: rows midway between neighbouring pairs (side-geometry.js COPPER_LANES: 1.8 mm apart from
    # 2.4 mm off the centre line), clear of the breakout, the packages and the rear termination; none on a half whose
    # bottom-face pairs jog out to its chip (they run on those rows)
    rows=[s*(.24+.18*k+.09) for s in [-1,1] for k in range(3) if not (kind=='AEC' or (kind=='ACC' and s<0))]
    chip={'ACC':(x-.925,x-.185,zc-.35,zc+.35),'AEC':(x-.92,x+.92,zc-.52,zc+.52)}.get(kind)
    k=0
    for rx in rows:
        for j in range(12):
            vz=1.5-j*.25
            vx=x+rx
            if chip and chip[0]-.04<vx<chip[1]+.04 and chip[2]<vz<chip[3]:continue
            # a via reads only as its ring on the card top: one flat hexagon at the old barrel's top face
            ring=[xyz((vx+.018*math.cos(a*math.pi/3),top+.0035,vz+.018*math.sin(a*math.pi/3))) for a in range(6)]
            mesh=bpy.data.meshes.new(kind+' stitching via');mesh.from_pydata(ring,[],[tuple(range(6))]);mesh.update()
            if mesh.polygons[0].normal.z<0:mesh.flip_normals()     # Blender +Z is native up
            o=bpy.data.objects.new(kind+' stitching via',mesh);bpy.context.collection.objects.link(o);mesh.materials.append(m['via'])
            k+=1
    return k

def silk_outline(name, x, z, w, d, m):
    t=.008
    for s in [-1,1]:
        box(name+' outline',(x+s*w/2,CARD_TOP+.0015,z),(t,.004,d),m['silk'],0)
        box(name+' outline',(x,CARD_TOP+.0015,z+s*d/2),(w,.004,t),m['silk'],0)

def copper_cap(name, x, y, z, along_x, m):
    L,Wd,H=.06,.03,.03
    dims=(L,H,Wd) if along_x else (Wd,H,L)
    box(name+' body',(x,y+H/2,z),dims,m['ceramic'],0)
    for s in [-1,1]:
        off=(s*(L/2-.008),0) if along_x else (0,s*(L/2-.008))
        box(name+' termination',(x+off[0],y+H/2,z+off[1]),(.016,H+.002,Wd+.002) if along_x else (Wd+.002,H+.002,.016),m['lead'],0)

def loft_u(name, cx, stations, y0, t, f, material, flip=False, bevel=.018):
    # One closed U-channel section lofted along z through (z, outer width,
    # height) stations: a die-cast half shell with its floor and both walls in
    # one watertight mesh (no coincident faces between separate boxes).
    # flip=True opens it downward: the upper half of the clamshell.
    rings=[]
    for z,w,h in stations:
        prof=[(-w/2,h),(-w/2,0),(w/2,0),(w/2,h),(w/2-t,h),(w/2-t,f),(-w/2+t,f),(-w/2+t,h)]
        rings.append([xyz((cx+u,y0+(h-v if flip else v),z)) for u,v in prof])
    verts=[v for r in rings for v in r];faces=[]
    for j in range(len(rings)-1):
        a0,b0=j*8,(j+1)*8
        for i in range(8):
            k=(i+1)%8;faces.append((a0+i,a0+k,b0+k,b0+i))
    for base in [0,(len(rings)-1)*8]:
        for q in [(7,0,1,6),(6,1,2,5),(5,2,3,4)]:faces.append(tuple(base+i for i in q))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);mesh.materials.append(material)
    bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
    if bevel:
        b=o.modifiers.new('Die-cast edge radius','BEVEL');b.width=bevel*.01;b.segments=3;b.limit_method='ANGLE'
        bpy.ops.object.modifier_apply(modifier=b.name)
        w=o.modifiers.new('Face weighted normals','WEIGHTED_NORMAL');w.keep_sharp=True
        bpy.ops.object.modifier_apply(modifier=w.name)
    for p in mesh.polygons:p.use_smooth=True
    o.select_set(False)
    return o

def copper():
    m=reset(); zc=-.2
    m['shell']=mat('Satin die-cast zinc',(.5,.53,.56),.9,.36)
    m['cut']=mat('Sectioned overmold face',(.2,.21,.22),0,.7)
    m['endfill']=mat('Cable end filler',(.045,.05,.055),0,.8)
    m['endfoil']=mat('Cable end shield foil',(.62,.65,.69),.85,.34)
    m['endinsul']=mat('Cable end insulation',(.8,.78,.72),0,.5)
    m['endcu']=mat('Cable end copper',(.68,.31,.13),.8,.3)
    # OSFP MSA rev 5.22 Table 3-3: copper cables' color code is black
    m['pull']=mat('Molded black pull tab (OSFP copper)',(.016,.018,.021),0,.62)
    m['backshell']=mat('Molded black backshell',(.028,.031,.035),0,.55)
    # Credo's CLOS AEC: "Recognizable, purple LSZH jacket" (credo-clos-aec-800g-brief)
    m['purple']=mat('Purple LSZH jacket (Credo AEC)',(.2,.07,.34),0,.6)
    # Matte polymer: a low specular level keeps the broad studio softbox from
    # sheeting across these flat molded faces.
    for k in ['pull','boot','cut','backshell','purple']:
        m[k].node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.15
    m['lead']=mat('Tinned package leads',(.72,.73,.74),1,.28)
    m['etch']=mat('Laser etched package mark',(.2,.22,.24),.1,.62)
    m['substrate']=mat('Dark BGA substrate',(.03,.05,.04),.05,.5)
    m['nickel']=mat('Nickel plated package lid',(.62,.63,.64),1,.24)
    m['inductor']=mat('Molded power inductor',(.15,.15,.16),.1,.6)
    m['via']=mat('ENIG via ring',(.85,.66,.36),.7,.3)
    m['silk']=mat('White silkscreen',(.8,.82,.8),0,.7)
    for kind,x in [('DAC',-4.6),('ACC',0),('AEC',4.6)]:
        top=TOPS[kind];tw=TWINAX[kind]
        osfp_lower_case(kind,x,top,m)
        osfp_cover(kind,x,top,m)
        osfp_backshell(kind,x,m,tw)
        cable_cutaway(f'{kind} sectioned jacket',x,m,tw,tw['boot'],m['purple'] if kind=='AEC' else None)
        if kind!='DAC':
            copper_active_package(kind,x,zc,m)
        copper_card_detail(kind,x,zc,m)
        copper_pull(kind+' release pull',x,m,.9+LIFT+BACKSHELL_R)
    internals('copper')
    export('copper-hardware',m,[OSFP_W,BACK-FRONT])

# Optional target avoids unrelated asset churn.
targets = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['coherent','copper']
if 'coherent' in targets: coherent()
if 'copper' in targets: copper()
