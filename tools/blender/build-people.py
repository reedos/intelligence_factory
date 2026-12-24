"""The people of the site, from the Unreal build's draped clothes: public/models/people-hall.glb and people-site.glb, and tools/blender/people.blend.
blender -b --factory-startup -P tools/blender/build-people.py -- <the Unreal project> [only=HALL_WALK] [show=<out prefix>]
then node tools/compress-models.mjs public/models/people-hall.glb public/models/people-site.glb

The clothes are the Unreal build's own (Tools/outfit_build.py there: cut, draped and posed by its tools), taken in the pose of
each person's clip and reduced to a few thousand triangles, with the folds kept in the shading normals and the occlusion in
the vertex colours. Head, hair and hands are simple shapes made here, light skinned with few features: no MetaHuman geometry is on the site.
One mesh and one material a figure; the colour is per vertex. Origin between the feet at the floor, facing +X as movers() drives."""
import bpy, bmesh, sys, math, pathlib, gzip, json
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree
import openvdb as vdb
HERE=pathlib.Path(__file__).resolve().parent; ROOT=HERE.parent.parent
argv=sys.argv[sys.argv.index('--')+1:]; UE=pathlib.Path(argv[0]); O=dict(a.split('=',1) for a in argv[1:])
exec((UE/'Tools/blender_hd/outfit/clip.py').read_text())
srgb=lambda h: tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/3294.6 for i in (1,3,5))
# colours by eye from the Unreal looks (ue_if_outfit.py LOOKS), lifted a little: the site's hall is lit dimmer
FIG={
 'HALL_WALK':  dict(who='Tech6',kit='staff',shirt='#6a7350',trousers='#655a4e',skin='#e0b698',hair='#4a3526',cut='short',cap='#2b3340'),
 'HALL_TABLET':dict(who='Tech3',kit='staff',shirt='#8d7f62',trousers='#474c54',skin='#e4bea2',hair='#5a4230',cut='short',cap='#3b4148'),
 'HALL_LOOK':  dict(who='Tech5',kit='staff',shirt='#7d93a8',trousers='#505258',skin='#e2ba9e',hair='#6a5a4c',cut='short',cap='#2f3b50'),
 'HALL_TABLET2':dict(who='Tech2',kit='staff',shirt='#85888c',trousers='#414752',skin='#e6c2a8',hair='#6b4c34',cut='tail',cap='#2f3b50'),
 'HALL_WALK2': dict(who='Tech7',kit='staff',shirt='#55595f',trousers='#3e434b',skin='#e4bea2',hair='#7a5c3e',cut='tail',cap='#3a3d42'),
 'HALL_RACK':  dict(who='Tech1',kit='staff',shirt='#3c4d68',trousers='#42454b',skin='#e0b698',hair='#4a3526',cut='short',cap='#5b6066'),
 'HALL_RACK2': dict(who='Tech4',kit='staff',shirt='#52677d',trousers='#655a4e',skin='#e6c2a8',hair='#55402e',cut='tail',cap='#3b4148'),
 'SITE_WALK':  dict(who='Walk2',kit='site',shirt='#8d7f62',trousers='#525760',skin='#e0b698',hair='#4a3526',cut='short'),
 'SITE_WALK2': dict(who='Walk1',kit='site',shirt='#52677d',trousers='#505258',skin='#e6c2a8',hair='#7a5c3e',cut='tail'),
 'SITE_STAND': dict(who='Walk2',kit='site',pose='Tech5',arms='own',shirt='#52677d',trousers='#474c54',skin='#e2ba9e',hair='#5a4230',cut='short'),
 'SITE_STAND2':dict(who='Walk3',kit='site',pose='Tech3',arms='own',shirt='#3c4d68',trousers='#655a4e',skin='#e4bea2',hair='#6b4c34',cut='tail'),
}
KEEP={'Trousers':1500,'Shirt':2300,'Vest':1500,'Boots':700,'Sole':260,'Hat':420,'Gloves':700,'Glasses':0,'Badge':0,'Case':40,'Screen':8,'Tape':360,'Trim':300,'Knit':120,'Photo':0,'Band':0,'Metal':40,'Skin':0}
FIXED={'Vest':'#b9c63a','Boots':'#3a2f26','Sole':'#1b1a19','Hat':'#dcdad2','Gloves':'#26282b','Glasses':'#1c1d1f','Badge':'#d6d6d2','Case':'#1d1f22','Screen':'#3b5870','Tape':'#b9bdc0','Trim':'#222327','Knit':'#6c6f73','Metal':'#9a9a9c','Photo':'#8a7a70','Band':'#33507a'}
def capsule(a,b,r0,r1=None):
    a,b=np.array(a,float),np.array(b,float); r1=r0 if r1 is None else r1
    def f(X):
        d=b-a; t=np.clip(((X-a)@d)/max(d@d,1e-12),0,1); return np.linalg.norm(X-a-t[:,None]*d,axis=1)-(r0+(r1-r0)*t)
    return f
def ell(c,r):
    c,r=np.array(c,float),np.array(r,float)
    def f(X):
        q=(X-c)/r; k=np.linalg.norm(q,axis=1); g=np.linalg.norm(q/r,axis=1); return k*(k-1)/np.maximum(g,1e-6)
    return f
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def mesh_of(f,lo,hi,h,name,tris):
    lo,hi=np.array(lo),np.array(hi); n=np.ceil((hi-lo)/h).astype(int)+1; G=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*h for i in range(3)],indexing='ij'),-1).reshape(-1,3)
    v=np.clip(np.concatenate([f(G[i:i+200000]) for i in range(0,len(G),200000)]),-3*h,3*h).reshape(n).astype(np.float32)
    g=vdb.FloatGrid(3*h); g.copyFromArray(v); p,t,q=g.convertToPolygons(0.0,0.0); p=p*h+lo
    me=bpy.data.meshes.new(name); me.from_pydata(p.tolist(),[],[tuple(int(i) for i in x) for x in (*t,*q)]); me.update(); me.calc_loop_triangles(); w=p[[v for q_ in me.loop_triangles for v in q_.vertices]].reshape(-1,3,3)
    if np.einsum('ij,ij->i',w[:,0],np.cross(w[:,1],w[:,2])).sum()<0: me.flip_normals()      # faces out: the browser draws one side
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); return thin(o,tris)
def thin(o,tris):
    src=o.copy(); src.data=o.data.copy(); n=sum(len(p.vertices)-2 for p in o.data.polygons)
    if n>tris:
        bpy.context.view_layer.objects.active=o; m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/n; m.use_collapse_triangulate=True
        dg=bpy.context.evaluated_depsgraph_get(); o.data=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear()
    o['src']=src; return o
SKULL,FACE=ell((0,.012,.034),(.075,.094,.090)),ell((0,-.028,-.040),(.057,.066,.076))
def head(X):
    """a simple head round the origin (between the ears), facing -y: a soft brow, nose, chin and ears, and no more face than that"""
    d=smin(SKULL(X),FACE(X),.035)
    for f,k in ((ell((0,-.064,-.092),(.028,.026,.022)),.03),(capsule((-.028,-.084,.012),(.028,-.084,.012),.012),.02),(capsule((0,-.094,.002),(0,-.105,-.034),.0075,.0115),.014),
                (ell((.076,.012,-.008),(.009,.016,.028)),.008),(ell((-.076,.012,-.008),(.009,.016,.028)),.008)): d=smin(d,f(X),k)
    for q in (1,-1): d=-smin(-d,ell((q*.030,-.108,-.006),(.018,.012,.011))(X),.018)
    return d
def hair(cut):
    """a plain head of hair on it: short, or tied back"""
    def f(X):
        base=smin(SKULL(X),ell((0,.030,-.030),(.062,.068,.070))(X),.03)-(.006+.005*np.clip((X[:,2]-.02)/.07,0,1))
        line=np.where(X[:,1]<-.02,.062-.35*np.clip(np.abs(X[:,0])-.045,0,1),np.interp(X[:,1],[-.02,-.004,.026,.05,.12],[.034,-.004,.004,-.036,-.052])); d=np.maximum(base,line-X[:,2])
        if cut=='tail': d=smin(d,smin(ell((0,.115,.010),(.026,.030,.028))(X),capsule((0,.125,0),(0,.118,-.13),.022,.010)(X),.02),.012)
        return d
    return mesh_of(f,(-.10,-.13,-.16),(.10,.17,.15),.004,'hair',420)
def cap():
    """a plain work cap, with a slightly curved peak that stands clear of the brow (a lower one hid the eyes like a blindfold); no badge or lettering"""
    crown=ell((0,.012,.036),(.090,.110,.103))
    def f(X):
        x,y,z=X[:,0],X[:,1],X[:,2]; d=np.maximum(crown(X),np.interp(y,[-.10,.0,.11],[.030,.020,.002])-z)
        top=.041-3.6*x*x-.10*np.clip(-.085-y,0,1); r=np.hypot(x/.072,(y+.088)/.082); peak=np.maximum(np.maximum((r-1)*.072,np.abs(z-top)-.0028),y+.060)
        return smin(d,peak,.014)
    return mesh_of(f,(-.11,-.19,-.03),(.11,.14,.16),.0025,'cap',620)
def hand(sg):
    """a relaxed bare hand: wrist at the origin, fingers down -z, palm toward the thigh (-x for the left)"""
    s=sg; f=[(capsule((0,0,.035),(0,0,-.01),.026,.025),.02),(ell((0,-.004,-.055),(.016,.040,.050)),.02)]
    for y,l,c in ((-.032,.066,.012),(-.011,.076,.016),(.010,.070,.020),(.029,.054,.022)):
        a=(0,y,-.092); b=(-s*c*.6,y,-.092-l*.55); e=(-s*c*2.0,y,-.092-l); f+=[(capsule(a,b,.0098,.0090),.008),(capsule(b,e,.0090,.0075),.004)]
    f+=[(capsule((-s*.004,-.030,-.030),(-s*.016,-.052,-.066),.013,.0105),.014),(capsule((-s*.016,-.052,-.066),(-s*.022,-.050,-.098),.0105,.0085),.005)]
    def d(X):
        v=f[0][0](X)
        for g,k in f[1:]: v=smin(v,g(X),k)
        return v
    return mesh_of(d,(-.07,-.09,-.19),(.07,.07,.07),.0035,'hand%+d'%sg,420)
def build(name,F):
    bpy.ops.wm.open_mainfile(filepath=str(UE/f"Saved/outfit/{F['who']}_{F['kit']}/t.blend")); global bones,bi,par,HEAD
    arm=bpy.data.objects['rig']; bones=[b.name for b in arm.data.bones]; bi={n:i for i,n in enumerate(bones)}; par=[bi[b.parent.name] if b.parent else -1 for b in arm.data.bones]; HEAD=np.array([b.head_local for b in arm.data.bones])
    _,P=load_clip(UE/f"SourceArt/people/{F.get('pose',F['who'])}/clip.json.gz")
    if 'Walk' in name.title() or 'WALK' in name: M=P[int(np.argmax([math.asin(np.clip((m[0][bi['thigh_l']]@np.array([0,0,1.]))[1],-1,1)) for m in P]))]
    else: M=P[len(P)//2]
    if 'pose' in F:      # another person's stance on this one's bones; arms='own': the arms as they hang mid-stride
        own=load_clip(UE/f"SourceArt/people/{F['who']}/clip.json.gz")[1]; k=int(np.argmin([abs((m[0][bi['thigh_l']]@np.array([0,0,1.]))[1]-(m[0][bi['thigh_r']]@np.array([0,0,1.]))[1]) for m in own])); hang=own[k]
        def under(i):
            while i>=0:
                if bones[i] in ('clavicle_l','clavicle_r'): return True
                i=par[i]
            return False
        Rm=np.zeros((len(bones),3,3)); t=np.zeros((len(bones),3))
        for i in range(len(bones)):
            p=par[i]; S=hang if F.get('arms')=='own' and under(i) else M; Rp=Rm[p] if p>=0 else np.eye(3)
            Rm[i]=Rp@((S[0][p].T if p>=0 else np.eye(3))@S[0][i]); t[i]=(Rp@HEAD[i]+t[p] if p>=0 else HEAD[i])-Rm[i]@HEAD[i]
        M=(Rm,t)
    ob=bpy.data.objects['Workwear']; n=len(ob.data.vertices); X=np.array([v.co for v in ob.data.vertices]); W=np.zeros((n,len(bones)),np.float32); gm=[bi[g.name] for g in ob.vertex_groups]
    for v in ob.data.vertices:
        for g in v.groups: W[v.index,gm[g.group]]=g.weight
    W/=W.sum(1,keepdims=True); Y=np.zeros_like(X)
    for j in np.where(W.max(0)>0)[0]: k=W[:,j]>0; Y[k]+=W[k,j,None]*(X[k]@M[0][j].T+M[1][j])
    me=ob.data; me.vertices.foreach_set('co',Y.astype(np.float32).ravel()); me.update()
    c=np.zeros(n*4,np.float32); me.color_attributes['Col'].data.foreach_get('color',c); ao=c.reshape(-1,4)[:,0]
    mi=np.zeros(len(me.polygons),int); me.polygons.foreach_get('material_index',mi); parts=[]
    kinds=[m.name.split('_')[-1].split('.')[0] for m in me.materials]; tag=[v for q in np.where(np.isin(mi,[i for i,k in enumerate(kinds) if k=='Badge']))[0] for v in me.polygons[q].vertices]
    for i,kind in enumerate(kinds):
        faces=np.where(mi==i)[0]
        if kind=='Trim' and tag: faces=np.array([q for q in faces if np.linalg.norm(X[list(me.polygons[q].vertices)].mean(0)-X[tag].mean(0)-(0,0,.052))>.022])      # the badge's own clip goes with it
        if not len(faces) or not KEEP.get(kind,0): continue
        fv=[tuple(me.polygons[q].vertices) for q in faces]; used=sorted({v for q in fv for v in q}); r={v:k for k,v in enumerate(used)}
        d=bpy.data.meshes.new(kind); d.from_pydata(Y[used].tolist(),[],[tuple(r[v] for v in q) for q in fv]); d.update(); d.polygons.foreach_set('use_smooth',[True]*len(fv)); o=bpy.data.objects.new(kind,d); bpy.context.scene.collection.objects.link(o)
        parts.append((thin(o,KEEP[kind]),F.get(kind.lower()) or FIXED[kind],Y[used],ao[used]))
    def put(o,bone,A,colour):
        T=np.array(M[0][bi[bone]]); 
        for q in (o,o['src']): q.data.transform(Matrix.Translation(Vector(T@HEAD[bi[bone]]+M[1][bi[bone]]))@Matrix(T.tolist()).to_4x4()@A)
        parts.append((o,colour,None,None))
    fc=np.array([v.co for v in bpy.data.objects['face'].data.vertices]); up=fc[fc[:,2]>HEAD[bi['head']][2]]; top,front=up[:,2].max(),up[:,1].min()
    J=lambda b,o=(0,0,0): M[0][bi[b]]@(HEAD[bi[b]]+np.array(o))+M[1][bi[b]]
    T,o=M[0][bi['head']],J('head',(0,front+.118-HEAD[bi['head']][1],top-.126-HEAD[bi['head']][2]))      # the middle of the head, posed
    a,b,c=J('neck_01',(0,.006,-.035)),J('neck_02',(0,.004,0)),J('head',(0,.010,.02)); fa,fb=capsule(a,b,.058,.055),capsule(b,c,.055,.053)      # the neck bends between the shoulders and the head, one skin with it
    P_=np.array([a,b,c,o]); parts.append((mesh_of(lambda X:smin(head((X-o)@T),smin(fa(X),fb(X),.02),.035),P_.min(0)-.15,P_.max(0)+.15,.004,'head',1100),F['skin'],None,None))
    put(hair(F['cut']),'head',Matrix.Translation(Vector((o-J('head'))@T)),F['hair'])
    if F['kit']=='staff': put(cap(),'head',Matrix.Translation(Vector((o-J('head'))@T)),F['cap'])
    if F['kit']=='staff':
        for s,sg in (('_l',1),('_r',-1)):
            a,b=HEAD[bi['lowerarm'+s]],HEAD[bi['hand'+s]]; k=HEAD[bi['middle_metacarpal'+s if 'middle_metacarpal'+s in bi else 'middle_01'+s]]; th=HEAD[bi['thumb_01'+s]]
            z=-(HEAD[bi['middle_01'+s]]-b); z/=np.linalg.norm(z); y=-(th-b); y-=z*(y@z); y/=np.linalg.norm(y); x=np.cross(y,z); put(hand(sg),'hand'+s,Matrix(np.array([x,y,z]).T.tolist()).to_4x4(),F['skin'])
    # one mesh: normals and occlusion from the full-size parts, colour per vertex
    V=[];N=[];C=[];T=[]
    for o,colour,YY,a in parts:
        src=o['src']; sv=np.array([v.co for v in src.data.vertices]); sn=np.array([v.normal for v in src.data.vertices]); kd=KDTree(len(sv)); [kd.insert(p,i) for i,p in enumerate(sv)]; kd.balance(); o.data.calc_loop_triangles(); base=len(V); on=[v.normal for v in o.data.vertices]
        for v in o.data.vertices:
            near=kd.find_n(v.co,6); nn=sum((Vector(sn[i])/(d+.002) for _,i,d in near),Vector()); nn=nn.normalized() if nn.length>1e-6 and nn.dot(on[v.index])>0 else on[v.index]
            k=1.0 if a is None else float(np.mean([a[i] for _,i,_d in near])); V.append(tuple(v.co)); N.append(tuple(nn)); C.append((*[q*(.30+.70*k) for q in srgb(colour)],1.0))
        T+=[tuple(base+i for i in t.vertices) for t in o.data.loop_triangles]
    lift=-min(v[2] for v in V); R=lambda p,l=0: (-p[1],p[0],p[2]+l)      # facing -y -> +x
    return dict(name=name,V=[R(v,lift) for v in V],N=[R(v) for v in N],C=C,T=T)
out=[build(n,F) for n,F in FIG.items() if n in O.get('only',','.join(FIG)).split(',')]
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; mat=bpy.data.materials.new('Work clothes, colour per vertex'); mat.use_nodes=True; b=mat.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.82; b.inputs['Metallic'].default_value=0
at=mat.node_tree.nodes.new('ShaderNodeVertexColor'); at.layer_name='Col'; mat.node_tree.links.new(at.outputs[0],b.inputs['Base Color'])
for k,g in enumerate(out):
    me=bpy.data.meshes.new(g['name']); me.from_pydata(g['V'],[],g['T']); me.update(); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.normals_split_custom_set_from_vertices(g['N'])
    a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.array(g['C'],np.float32).ravel()); me.color_attributes.active_color=a; me.color_attributes.render_color_index=0; me.materials.append(mat)
    e=bpy.data.objects.new(g['name'],None); S.collection.objects.link(e); o=bpy.data.objects.new(g['name']+' figure',me); S.collection.objects.link(o); o.parent=e; v=np.array(g['V']); print('PEOPLE',g['name'],len(g['V']),'verts',len(g['T']),'tris, height',round(float(v[:,2].max()),3),v.min(0).round(2),v.max(0).round(2),flush=True)
if 'show' not in O:
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'people.blend'),compress=True)
    for part in ('HALL','SITE'):      # each level loads only its own people
        for o in S.objects: o.select_set(o.name.startswith(part))
        bpy.ops.export_scene.gltf(filepath=str(ROOT/f'public/models/people-{part.lower()}.glb'),use_selection=True,export_format='GLB',export_yup=True,export_apply=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_extras=False,export_animations=False)
else:
    for i,g in enumerate(out): bpy.data.objects[g['name']].location=(0,i*.95,0)
    m=(len(out)-1)*.95/2; cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera=cam; cam.data.lens=60
    def light(p,e,z): l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=z; o=bpy.data.objects.new('a',l); S.collection.objects.link(o); o.location=p; o.rotation_euler=(Vector((0,m,1))-Vector(p)).to_track_quat('-Z','Y').to_euler()
    light((3,m-3,3.4),260,1.5); light((2,m+4,2.4),70,2); light((-3,m,3),160,2); bpy.ops.mesh.primitive_plane_add(size=30); w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.08,.09,.1,1)
    S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=24; S.cycles.use_denoising=True; S.render.threads_mode='FIXED'; S.render.threads=8; S.render.resolution_x=int(O.get('w',max(700,430*len(out)))); S.render.resolution_y=900
    for tag,p in (('front',(5.2+m*1.5,m-1.4,1.5)),('back',(-5.2-m*1.5,m+1.2,1.5))):
        cam.location=p; cam.rotation_euler=(Vector((0,m,.9))-Vector(p)).to_track_quat('-Z','Y').to_euler(); S.render.filepath=O['show']+'_'+tag+'.png'; bpy.ops.render.render(write_still=True)
