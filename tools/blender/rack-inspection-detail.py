"""Rack-scale service hardware, using the close-up models' material/mechanical
language. Device counts and functional route centers belong to rack.js. Small
passives, fasteners and fabrication marks are representative, not a vendor BOM.
Only the exposed tray receives this detail; repeated closed trays stay batched.
"""
import bpy, bmesh, json, math
from pathlib import Path
from mathutils import Vector, Quaternion

LAY=json.loads((Path(__file__).resolve().parent/'references'/'rack-tray-layout.json').read_text())

def enhance(accel,m,box,cylinder,material):
    U=.04445
    h100=accel=='h100';rubin=accel=='rubin'
    # the pulled tray's frame in the rack, as rack.js built it (export-native-reference.mjs writes scene.userData.pulledTray)
    PT=LAY['rack']['pulledTray'][accel]
    yb=PT['floor'];pz=PT['z']
    pcb=material('Service solder mask',(.025,.073,.055),.25,.52)
    cap=material('Service ceramic passives',(.12,.14,.15),.2,.56)
    ink=material('Service PCB silkscreen',(.54,.62,.57),.0,.68)
    hose=material('Service coolant hose',(.042,.054,.060),.05,.6)
    # Black-jacketed DC harness with red/black conductor sleeves at the ends:
    # an orange jacket read as the 415 V AC legend color (and as coolant hose).
    power=material('Service insulated DC harness',(.018,.019,.021),.0,.55)
    pos=material('Service DC positive sleeve',(.42,.035,.03),.0,.5)
    neg=material('Service DC negative sleeve',(.02,.02,.022),.0,.4)
    def b(name,p,d,mat,bevel=.0005):return box('Inspection '+name,p,d,mat,1,bevel)
    def screw(x,y,z,r=.002):
        cylinder('Inspection captive fastener',(x,y,z),r,.0013,m['bright'],1)
        b('fastener drive',(x,y+.00075,z),(r*1.25,.0002,r*.25),m['dark'],0)
    def frame(name,x,y,z,w,d):
        for s in [-1,1]:
            b(name,(x+s*w/2,y,z),(.0006,.0002,d),ink,0)
            b(name,(x,y,z+s*d/2),(w,.0002,.0006),ink,0)
    def passives(x,y,z,span,n):
        for i in range(n):
            px=x+(i-(n-1)/2)*span/n
            # 3.2 x 2.1 mm parts cover a pixel or two at the closest camera:
            # one unbeveled 12-triangle body each (no separate terminations).
            b('decoupling body',(px,y,z),(.0032,.0015,.0021),cap,0)
    def tube(name,points,r,mat):
        curve=bpy.data.curves.new('Inspection '+name,'CURVE');curve.dimensions='3D'
        curve.resolution_u=6;curve.bevel_depth=r;curve.bevel_resolution=2
        spline=curve.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
        for point,(x,y,z) in zip(spline.bezier_points,points):
            point.co=(x,-z,y);point.handle_left_type='AUTO';point.handle_right_type='AUTO'
        obj=bpy.data.objects.new('Inspection '+name,curve);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
        # Convert before the exporter batches static hardware by material.
        bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj;bpy.ops.object.convert(target='MESH')
    # Swept parts in the rack's own coordinates (x right, y up, z to the front), for the opened switch tray's tubes,
    # harness and flyover ribbons: exact polylines with bent corners, where the Bezier tubes above overshoot.
    def mesh(name,verts,faces,mat):
        me=bpy.data.meshes.new('Inspection '+name);me.from_pydata([(x,-z,y) for x,y,z in verts],[],faces);me.update()
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        for e in bm.edges:e.smooth=not(len(e.link_faces)==2 and e.calc_face_angle(0)>math.radians(35))
        for f in bm.faces:f.smooth=True
        bm.to_mesh(me);bm.free()
        o=bpy.data.objects.new('Inspection '+name,me);bpy.context.collection.objects.link(o);o.data.materials.append(mat)
        return o
    def bent(points,bend):
        out=[Vector(points[0])]
        for a,c,e in zip(points,points[1:],points[2:]):
            a,c,e=Vector(a),Vector(c),Vector(e);r=min(bend,(a-c).length*.4,(e-c).length*.4)
            p,q=c+(a-c).normalized()*r,c+(e-c).normalized()*r
            for i in range(6):t=i/5;out.append((1-t)**2*p+2*t*(1-t)*c+t*t*q)
        out.append(Vector(points[-1]));return out
    def sweep(name,points,r,mat,sides=8,bend=.012):
        P=bent(points,bend);n=len(P);verts=[];faces=[]
        T=[(P[min(n-1,i+1)]-P[max(0,i-1)]).normalized() for i in range(n)]
        N=T[0].orthogonal().normalized()
        for i in range(n):
            if i:
                axis=T[i-1].cross(T[i])
                if axis.length>1e-9:N=Quaternion(axis.normalized(),T[i-1].angle(T[i]))@N
            N=(N-T[i]*N.dot(T[i])).normalized();B=T[i].cross(N)
            verts+=[tuple(P[i]+(N*math.cos(k*math.tau/sides)+B*math.sin(k*math.tau/sides))*r) for k in range(sides)]
        for i in range(n-1):
            for k in range(sides):a=i*sides+k;c=i*sides+(k+1)%sides;faces.append((a,c,c+sides,a+sides))
        faces+=[tuple(range(sides-1,-1,-1)),tuple(range((n-1)*sides,n*sides))]
        return mesh(name,verts,faces,mat)
    def ribbon(name,points,w,t,mat):
        # a flat cable: its width lies level, across its run
        P=[Vector(q) for q in points];n=len(P);verts=[];faces=[];up=Vector((0,1,0))
        for i in range(n):
            T=(P[min(n-1,i+1)]-P[max(0,i-1)]).normalized();S=T.cross(up).normalized();V=S.cross(T)
            verts+=[tuple(P[i]+S*a*w/2+V*c*t/2) for a,c in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        for i in range(n-1):
            for k in range(4):a=i*4+k;c=i*4+(k+1)%4;faces.append((a,c,c+4,a+4))
        faces+=[(3,2,1,0),tuple(range((n-1)*4,n*4))]
        return mesh(name,verts,faces,mat)
    def control_board(name,x,y,z,w,d):
        b(name,(x,y,z),(w,.002,d),pcb,0)
        frame(name+' outline',x,y+.0012,z,w-.004,d-.004)
        for sx in [-1,1]:
            for sz in [-1,1]:screw(x+sx*(w/2-.005),y+.002,z+sz*(d/2-.005),.0016)
        for sz in [-1,1]:passives(x,y+.003,z+sz*d*.37,w*.7,10)
    # The pulled compute tray itself (chassis, boards, plates, memory, fans, front and rear) is not authored here: compute-blender.js seats
    # the tray level's own GLB (compute-tray-<accel>.glb, built by build-compute.py from tray.js / tray-rubin.js) in the rack at the frame
    # rack.js reports, so the two levels draw one tray. What is the rack's own, outside the tray's walls, is its telescoping slide rails.
    for x in [-.254,.254]:
        b('telescopic rail bearing',(x,yb+.003,pz-.29),(.008,.006,1.12),m['graphite'])
        b('telescopic rail slide',(x,yb+.007,pz-.12),(.006,.004,.81),m['bright'])
        for dz in [-.34,.15,.35]:screw(x,yb+.01,pz+dz,.0023)
    # Existing switch inspection tray: socket retainers, passives and board
    # alignment markings add detail without changing the two/four ASIC census.
    if not h100:
        # the NVL72 opened switch tray, as rack.js opened it (rack-tray-layout.json rack.switchTray): its rows y, center z and depth
        ST=LAY['rack']['switchTray'][accel];sy=ST['y'];sz=ST['z'];rear=sz-ST['depth']/2
        # What the tray must keep to (12/03/2026, after the Unreal build's review of this tray): nothing stands above its
        # wall top (sy + 0.45U; the closed tray above is 2.7 mm over that), so it could slide back in; its rear
        # connectors and couplings stand at its rear edge, in line with the rack's four cartridges and its two manifold
        # stubs (rack.js cartX, nozzleX), not 108 mm in at their own six positions; and every cable has two ends. Until
        # then the coolant tubes and the power harness ran 4 to 14 mm above the wall top, two tubes crossed through each
        # other over the middle, the couplings hung 22 mm over the pan, the harness ended in the air over a converter and
        # nothing ran from the switch chips to the rear connectors.
        GEN=LAY['rubin' if rubin else 'nvl']['rear'];un=LAY['unit']
        cart=sorted(x*un for x in GEN['connectorX'] if x>0);qdx=max(GEN['manifoldX'])*un
        pan=ST['floor']+.006;board=ST['floor']+.0105;wall=sy+U*.45
        yt,tr=sy+.016,.003                 # coolant tubes: 1 mm under the wall top, over the flyover ribbons
        sites=[(-.10,-.12),(.10,-.12),(-.10,.06),(.10,.06)] if rubin else [(-.11,rear+.2-sz),(.11,rear+.2-sz)]
        rows=sorted({round(sz+dz,6) for _,dz in sites});cx=max(x for x,_ in sites)
        for x,dz in sites:
            frame('switch socket outline',x,sy-.009,sz+dz,.112,.112)
            for s in [-1,1]:
                passives(x,sy-.008,sz+dz+s*.059,.083,12)
                for side in [-1,1]:screw(x+side*.049,sy-.001,sz+dz+s*.049,.002)
            # Liquid-cooled switch package: its actual silicon stays underneath.
            b('NVSwitch cold plate',(x,sy+.014,sz+dz),(.091,.010,.091),m['shell'],.003)
            for side in [-1,1]:
                b('switch cold plate seal',(x,sy+.0088,sz+dz+side*.043),(.083,.0015,.0018),m['dark'],0)
                for k in range(6):
                    vx=x+side*.062;vz=sz+dz-.041+k*.016
                    b('switch VRM inductor',(vx,sy-.004,vz),(.012,.010,.012),m['graphite'])
                    b('switch VRM crown',(vx,sy+.0015,vz),(.009,.001,.009),m['shell'],0)
                # a coolant port on the plate's rear face, either side
                cylinder('Inspection switch tube gland',(x+side*.025,yt,sz+dz-.0455-.003),.0052,.008,m['bright'],1,'z')
            for k in range(5):b('switch plate etch',(x-.012+k*.006,sy+.0192,sz+dz+.018),(.002,.0003,.009),m['etch'],0)
        # Coolant, one loop a chip row, in series: from the supply coupling at the rear left through the left plate, a
        # jumper behind the plates to the right plate, and out to the return coupling at the rear right. No tube crosses
        # another. A front row's tubes (Vera Rubin) run beside the rear row's, outboard of them.
        for ri,rz in enumerate(rows):
            xq=qdx+(ri-(len(rows)-1)/2)*.008;zp=rz-.0455
            for side in [-1,1]:
                sweep('switch coolant tube',[(side*xq,yt,rear+.012),(side*xq,yt,rz-.125),(side*(cx+.025),yt,rz-.08),(side*(cx+.025),yt,zp)],tr,hose)
            sweep('switch coolant jumper',[(-(cx-.025),yt,zp),(-(cx-.025),yt,rz-.085),(cx-.025,yt,rz-.085),(cx-.025,yt,zp)],tr,hose)
        control_board('switch power distribution',0,sy-.010,sz+.16,.35,.090)
        control_board('switch management board',0,sy-.010,sz+.31,.37,.125)
        for x in [-.15,-.10,-.05,.05,.10,.15]:
            b('switch converter body',(x,sy-.002,sz+.16),(.028,.015,.035),m['graphite'])
            for j in range(3):cylinder('Inspection converter capacitor',(x-.010+j*.010,sy+.007,sz+.194),.003,.013,m['dark'],1)
        b('switch controller',(0,sy-.003,sz+.30),(.036,.009,.040),m['graphite'])
        b('switch boot storage',(.10,sy-.005,sz+.30),(.025,.006,.077),pcb)
        for z in [.277,.300,.323]:b('boot storage package',(.10,sy,sz+z),(.018,.004,.014),m['graphite'])
        cylinder('Inspection switch service battery',(-.10,sy-.002,sz+.32),.012,.006,m['bright'],1)
        for x in [-.16,-.055,.055,.155]:
            for dz in [.265,.285,.325,.355]:
                passives(x,sy-.007,sz+dz,.025,7)
        for side in [-1,1]:
            for k in range(12):passives(side*.187,sy-.009,rear+.17+k*.030,.018,5)
            b('control harness socket',(side*.053,sy-.003,sz+.35),(.032,.012,.013),m['graphite'])
            for k in range(8):b('control harness contact',(side*.053-.012+k*.0035,sy+.0035,sz+.35),(.001,.001,.007),m['bright'],0)
        # Flyover twinax from the switch chips to the rear: two lanes a side, over the inductor columns either side of the
        # chips (the free strips beside the cold plates), three flat ribbons stacked in each. Each ribbon leaves a board
        # connector ahead of its chip row, rises to its place in the stack, runs back, moves over to its rear module and
        # drops into it. The four rear blind-mate modules stand at the tray's rear edge in line with the rack's four
        # cartridge housings. Representative: the tray's inner layout is not published (counts and places follow the model).
        twinax=material('Service twinax flyover ribbon',(.16,.18,.21),.3,.5)   # a satin jacket: bright foil bloomed white under the studio softbox
        RW,RT,RP,Y0=.020,.0017,.0018,sy+.0077
        lanes=[cx-.062+(.002 if rubin else 0),cx+.0565+(.005 if rubin else 0)]
        conns=[(rows[0]+.070,[0]),(rows[1]-.073,[1,2])] if len(rows)>1 else [(rows[0]+.075,[0]),(rows[0]+.105,[1]),(rows[0]+.135,[2])]
        step=lambda u:max(0,min(1,u))**2*(3-2*max(0,min(1,u)))
        zd0,zd1,zr,zm=rows[0]-.060,rear+.095,rear+.090,rear+.040
        for side in [-1,1]:
            for lx,mx in zip(lanes,cart):
                for zc,ks in conns:
                    b('flyover board connector',(side*lx,board+.0039,zc+.0055),(RW+.004,.0078,.011),m['graphite'],.0006)
                    b('flyover connector latch',(side*lx,board+.0080,zc+.0075),(RW-.002,.0006,.004),m['bright'],0)
                    for j,k in enumerate(ks):
                        yc=board+.004+.0024*j;Y=Y0+k*RP;ym=pan+.0042+.0024*k
                        zs={zc+.002,zc-.004,zm}|{zc-.004-.026*i/6 for i in range(1,7)}|{zd0-(zd0-zd1)*i/6 for i in range(7)}|{zr-.040*i/6 for i in range(7)}
                        pts=[];last=None
                        for z in sorted(zs,reverse=True):
                            if last is not None and last-z<.0005:continue
                            last=z
                            y=yc+(Y-yc)*step((zc-.004-z)/.026) if z>zr else Y+(ym-Y)*step((zr-z)/.040)
                            pts.append((side*(lx+(mx-lx)*step((zd0-z)/(zd0-zd1))),y,z))
                        ribbon('flyover twinax ribbon',pts,RW,RT,twinax)
                b('flyover ribbon wrap',(side*lx,Y0+RP,zd0+.012),(RW+.0016,3*RP+.0012,.005),m['dark'],.0004)
                b('NVLink rear blind mate module',(side*mx,(pan+sy+.0056)/2,rear+.021),(.046,sy+.0056-pan,.042),m['graphite'],.001)
                # Rear blind-mate contacts are electrical, with no optical receptacles.
                for k in range(9):b('rear electrical contact',(side*mx-.016+k*.004,sy-.005,rear-.0005),(.0015,.012,.003),m['bright'],0)
                for g in [-1,1]:cylinder('Inspection blind mate guide pin',(side*mx+g*.0205,sy-.005,rear-.004),.0016,.010,m['bright'],1,'z')
        for side in [-1,1]:
            # The DC harness: from the tray's power input at the rear, level along the board's middle, to a plug on a header
            # on the power distribution board (it stopped in the air over a converter), a heat-shrunk sleeve at each end.
            hz=sz+.136;yh=sy+.004
            sweep('switch power harness',[(side*.012,yh,rear+.010),(side*.012,yh,rear+.13),(side*.022,yh,rear+.19),(side*.022,yh,hz-.007)],.004,power)
            for x,z in [(side*.012,rear+.022),(side*.022,hz-.017)]:cylinder('Inspection DC conductor sleeve',(x,yh,z),.0048,.012,pos if side>0 else neg,1,'z')
            b('switch power header',(side*.022,sy-.0045,hz),(.016,.009,.009),m['dark'],.0005)
            b('switch power plug',(side*.022,yh,hz-.002),(.014,.008,.012),m['graphite'],.0008)
            b('switch power plug latch',(side*.022,yh+.0043,hz-.001),(.006,.0006,.008),m['bright'],0)
            b('switch power input',(side*.012,(pan+sy+.012)/2,rear),(.021,sy+.012-pan,.025),m['graphite'])
            # the coupling block stands on the pan at the rack's manifold stub (it hung over the pan at x 0.185)
            b('switch QD block',(side*qdx,(pan+sy+.0195)/2,rear+.005),(.030 if rubin else .032,sy+.0195-pan,.023),m['shell'])
