"""Visible product-scale mechanical redesign. No additional functional devices.
Dimensions are representative and keep all audited device/route coordinates.
"""
import bpy, math, json
from pathlib import Path

# The tray front's drives, cages and DPUs, and the rack's tray rows (references/rack-tray-layout.json, written by
# export-native-reference.mjs from the constants the scenes build from; tray units).
LAY=json.loads((Path(__file__).resolve().parent/'references'/'rack-tray-layout.json').read_text())

def enhance(kind,accel,m,box,cylinder,p3,material):
    titanium=material('Hero bead blasted titanium',(.28,.34,.40),.78,.27)
    ceramic=material('Hero graphite ceramic',(.10,.14,.18),.38,.34)
    dark=material('Hero deep service recess',(.009,.016,.023),.25,.46)
    trim=material('Hero polished edge',(.56,.64,.70),.90,.23)

    def ring(name,p,r,section,u,mat=titanium):
        bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,major_radius=r*u,minor_radius=section*u,location=p3(p,u))
        o=bpy.context.object;o.name=name;o.rotation_euler.x=math.pi/2;o.data.materials.append(mat)
        for f in o.data.polygons:f.use_smooth=True
    def front_frame(name,x,y,z,w,h,t,u,mat=titanium):
        for sy in [-1,1]:box(name+' horizontal',(x,y+sy*(h-t)/2,z),(w,t,t*1.6),mat,u,t*.38)
        for sx in [-1,1]:box(name+' vertical',(x+sx*(w-t)/2,y,z),(t,h-t*2,t*1.6),mat,u,t*.38)

    if kind=='rack':
        # Large visible planes need designed joinery, not only thin highlight lines.
        # Side cover remains a solid protective cover; grooves add no I/O.
        if accel=='h100':
            # the DGX H100 cabinet's side (rack-tray-layout.json rack.cabinet: 800 x 1,200 mm): the same cover, sized to it
            CB=LAY['rack']['cabinet'][accel];X,D=CB['W']/2,CB['D']
            box('Side cover perimeter reveal',(-X-.015,1.15,0),(.012,2.08,D-.094),dark,1,.004)
            box('Formed titanium side access panel',(-X-.026,1.15,0),(.014,2.014,D-.16),titanium,1,.006)
            for z in [-(D/2-.115),D/2-.115]:box('Recessed longitudinal shoulder',(-X-.038,1.15,z),(.006,1.91,.020),ceramic,1,.002)
            for z in [-.3,.3]:box('Pressed side stiffener',(-X-.038,1.15,z),(.009,1.70,.035),titanium,1,.004)
            for y in [.25,2.05]:
                for z in [-(D/2-.145),D/2-.145]:cylinder('Quarter turn panel fastener',(-X-.045,y,z),.010,.008,trim,1,'x')
        else:
            box('Side cover perimeter reveal',(-.315,1.15,0),(.012,2.08,.976),dark,1,.004)
            box('Formed titanium side access panel',(-.326,1.15,0),(.014,2.014,.91),titanium,1,.006)
            for z in [-.42,.42]:box('Recessed longitudinal shoulder',(-.338,1.15,z),(.006,1.91,.020),ceramic,1,.002)
            # Two interrupted channels stiffen one sheet; not extra rack enclosures.
            for z in [-.26,.26]:box('Pressed side stiffener',(-.338,1.15,z),(.009,1.70,.035),titanium,1,.004)
            for y in [.25,2.05]:
                for z in [-.39,.39]:cylinder('Quarter turn panel fastener',(-.345,y,z),.010,.008,trim,1,'x')
        # No upper fascia slab: it covered the snap-in blanking panels and read as a black block over the upper front.
        if accel!='h100':
            layout=LAY['rack']['layout']   # src/scenes/nvl72-layout.js
            # The free units over the management switches hold only blanking panels, so through the open (+x) side the
            # top bay read as an empty dark cavity. Close it with the same titanium side panel as the far side, over the
            # tray depth only: the A/B feed whips behind the trays (z < -0.435, rack.js FEED) stay in view.
            RK=LAY['rack'];y0=RK['usedTop'][accel];y1=2.236
            box('Top bay side cover reveal',(.315,(y0+y1)/2,.015),(.012,y1-y0,.9),dark,1,.004)
            box('Top bay titanium side panel',(.324,(y0+y1)/2,.015),(.010,y1-y0-.012,.884),titanium,1,.004)
            # One bezel finish per tray kind, as NVIDIA's DGX GB200 and GB300 rack figures show them: champagne compute and NVLink
            # switch trays, black power shelves (and management switches). Vera Rubin's faces are not published: satin.
            champagne=material('Compute tray bezel champagne',(.30,.255,.17),.62,.42)
            bezel={'ps':material('Power shelf bezel black',(.02,.022,.025),.4,.5),
                   'compute':champagne if accel!='rubin' else material('Compute tray bezel satin aluminum',(.44,.49,.54),.6,.42),
                   'switch':champagne if accel!='rubin' else titanium}
            ys=LAY['rack']['rowY'][accel]
            for i in range(36):
                if i in [LAY['rack']['switchPulled'],LAY['rack']['pulled']]:continue
                if accel=='rubin' and layout[i]=='ps':
                    # a 3RU 110 kW shelf spans two rows
                    if i%2:continue
                    front_frame('Service tray machined bezel',0,ys[i]+LAY['rack']['pitch']*.75,.479,.444,3*.039+2*.0054,.0045,1,bezel['ps'])
                    for x in [-.24,.24]:front_frame('Captive recessed latch',x,ys[i]+LAY['rack']['pitch']*.75,.490,.021,.029,.003,1,trim)
                    continue
                y=ys[i]
                # NVLink switch trays keep a plain face with their gold pull handles (rack.js serviceFace): no pressed louvers,
                # so up close they no longer read as the same grille as the compute trays.
                front_frame('Service tray machined bezel',0,y,.479,.444,.039,.0045,1,bezel.get(layout[i],titanium))
                for x in [-.24,.24]:
                    front_frame('Captive recessed latch',x,y,.490,.021,.029,.003,1,trim)
        else:
            # The three closed DGX H100 servers (rack-tray-layout.json h100; NVIDIA's "With a Bezel" figure): a thin painted rim
            # along the top and bottom of each foam bezel, between the ears. No perimeter frame: the ears carry the controls.
            H1=LAY['h100'];rim=material('DGX bezel rim painted tan',tuple((c/255)**2.2 for c in H1['ears']['rgb']),.35,.46)
            for i in [0,1,3]:
                y=H1['serverY'][i];z=H1['rackZ']['front']+.0105
                for s in [-1,1]:box('DGX bezel rim',(0,y+s*(H1['bezel']['h']/2+.002),z),(H1['bezel']['w'],.004,.006),rim,1,.001)
    elif kind=='tray':
        if accel=='rubin':return  # purpose-built modular bay hardware is authored in build-compute.py
        u=.1
        if accel!='h100':
            # Visible machined runners frame the board field, leaving the coolant tubes and the processor plates unobstructed.
            T=LAY['nvl']['tray'];ZF=T['D']/2
            for x in [-2.14,2.14]:
                box('Chassis titanium runner',(x,.37,0),(.11,.12,T['D']-.23),titanium,u,.035)
                for z in [-3.2,-1.6,0,1.6,3.2]:box('Runner recessed retention pad',(x,.439,z),(.065,.006,.28),dark,u,.01)
            for p in LAY['nvl']['plates']:
                if p['kind']=='nic':continue
                s=min(p['w'],p['d'])
                # Broad sculpted shoulders create large reflections at the overview distance without hiding the coolant fittings.
                # (on the seated plate: y is its copper's centre; the shoulders lift with the cooling layer)
                for side in [-1,1]:box('Cold plate forged shoulder',(p['x']+side*p['w']*.32,p['y']+.071,p['z']),(p['w']*.13,.075,p['d']*.72),titanium,u,.030)['ifxLayer']='cooling'
            # The eight dual-rotor fan modules (tray.js NVL_FANS): a molded lip round each rotor face and the cartridge bezel.
            molded=material('Hero molded fan bezel',(.022,.025,.029),0,.55)
            for f in LAY['nvl']['fans']:
                x,z,fy=f['x'],f['z'],.03+f['h']/2
                for side in [-1,1]:ring('Fan inlet molded lip',(x,fy,z+side*(f['d']/2+.002)),.165,.012,u,molded)
                front_frame('Removable fan cartridge bezel',x,fy,z+f['d']/2-.012,f['w']-.01,f['h']-.012,.025,u)
                for sx in [-1,1]:
                    for sy in [-1,1]:cylinder('Fan captive corner',(x+sx*(f['w']/2-.035),fy+sy*(f['h']/2-.04),z+f['d']/2+.008),.017,.012,trim,u,'z')
            # The four fitted E1.S sleds (bays 0, 2, 4, 6) get service faces and cooling ribs.
            FR=LAY['nvl']['front'][accel];DV=FR['drives']
            for i in DV['fitted']:
                x=DV['x'][i]
                front_frame('Drive sled face',x,DV['y'],ZF+.012,DV['w']+.002,DV['h']-.01,.016,u)
                box('Drive release paddle',(x,DV['y']-.06,ZF+.022),(DV['w']*.7,.12,.014),ceramic,u,.012)
                for k in range(5):box('Drive shell rib',(x,DV['y']+DV['h']/2+.006,DV['z']-DV['d']/2+.15+k*.2),(DV['w']-.027,.012,.028),titanium,u,.005)
            # The four OSFP cages with an open folded front frame. Each holds a seated module (native nose, pull tab and printed lid).
            OS=LAY['osfp']
            for x in FR['cageX']:
                front_frame('Folded OSFP cage mouth',x,FR['cageY'],ZF+.006,OS['cageW'],OS['cageH']+.016,.014,u,trim)
                for sx in [-1,1]:box('OSFP insertion guide',(x+sx*(OS['cageW']/2+.007),FR['cageY'],FR['cageZ']),(.014,OS['cageH'],.47),titanium,u,.005)
            # A machined edge either side of each BlueField-3's heat sink (tray.js and nvl-tray-layout.js dpuSink: on the card's
            # rear half, ahead of the front cover).
            SK=FR['dpuSink']
            for center in FR['dpuX']:
                for x in [center+SK['dx']-SK['w']/2-.025,center+SK['dx']+SK['w']/2+.025]:box('DPU thermal edge shoulder',(x,.31,SK['z']),(.025,.12,SK['d']+.03),titanium,u,.01)
            # The front half (nvl-tray-layout.js NVL_FRONT io, cover; NVIDIA's top views): a pressed stiffening rib along the
            # low rear section of each I/O module's inner wall, on its center side, and two formed beads across the front cover.
            # The low section starts behind the module's rear cable notch (nvl-tray-layout.js io.notch, cables redrawn 10/31/2026).
            IO=FR['io'];CV=FR['cover'];z0=IO['z0']+IO.get('notch',{}).get('d',0)
            for bx in FR['bays']:
                sIn=-1 if bx>0 else 1;wx=bx+sIn*(IO['w']/2-.006)
                box('I/O module pressed wall rib',(wx+sIn*.009,.03+IO['lowH']*.55,(z0+CV['z0'])/2),(.008,.022,CV['z0']-z0-.16),m['shell'],u,.004)
            for z in [CV['z0']+.045,CV['z0']+.49]:box('Front cover formed bead',(0,CV['y']+CV['t']/2+.004,z),(CV['w']-.12,.008,.02),m['shell'],u,.004)
        else:
            # Twelve front fan modules, four by three, two fans each behind
            # a molded bezel (DGX H100 user guide front figure).
            molded=material('Hero molded fan bezel',(.022,.025,.029),0,.55)
            for y in [.965,1.975,2.985]:
                for x in [-1.62,-.54,.54,1.62]:
                    front_frame('DGX fan module bezel',x,y,4.47,1.02,.97,.04,u,molded)
                    for s in [-1,1]:ring('DGX molded fan inlet',(x+s*.255,y,4.475),.21,.018,u,molded)
    else:
        u=.01
        # The package stiffener is one ring authored in build-compute.py.
