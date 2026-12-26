"""Owner's right hand, sculpted as one continuous surface (Lead, 12/26). Palm-local units (1 = 35.2 cm):
+Y to the fingertips, -Z the palm side, -X the thumb. Joints are the live rig's bind joints."""
import bpy, sys, numpy as np, openvdb as vdb
out=sys.argv[sys.argv.index('--')+1]
V=np.array
# joints (MCP, PIP, DIP), tip point, radii at each
F=[ [(-.0751,.241,0),(-.0792,.3322,-.0068),(-.0824,.4027,-.0211),(-.0843,.4440,-.0365)],
    [(-.0261,.241,0),(-.0261,.3430,-.0097),(-.0261,.4210,-.0297),(-.0261,.4660,-.0510)],
    [(.0250,.241,0),(.0283,.3357,-.0105),(.0309,.4073,-.0323),(.0322,.4470,-.0540)],
    [(.0729,.241,0),(.0778,.3158,-.0100),(.0814,.3714,-.0305),(.0832,.4000,-.0500)] ]
R=[(.0248,.0222,.0198,.0164),(.0250,.0228,.0204,.0170),(.0242,.0216,.0194,.0160),(.0214,.0189,.0169,.0143)]
TH=[(-.060,.070,-.020),(-.1293,.1446,-.0189),(-.1630,.2130,-.0250),(-.1800,.2570,-.0290)]
TR=(.036,.0290,.0262,.0205)
def sm(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def seg(P,a,b,ra,rb,flat=1.,waist=0.):
    a=V(a);b=V(b);d=b-a;t=np.clip(((P-a)@d)/(d@d),0,1)
    q=P-(a+t[...,None]*d); q=q*V([1,1,1/flat])
    return np.linalg.norm(q,axis=-1)-(ra+(rb-ra)*t-waist*np.sin(np.pi*t))
def ell(P,c,r):
    q=(P-V(c))/V(r); k=np.linalg.norm(q,axis=-1); return (k-1)*min(r)
def finger(P,j,r,fine):
    d=seg(P,j[0],j[1],r[0],r[1],.96,.0012)
    d=smin(d,seg(P,j[1],j[2],r[1],r[2],.95,.0010),.004)
    d=smin(d,seg(P,j[2],j[3],r[2],r[3],.92),.004)
    # pulp of the fingertip and the soft pads between the creases
    ax=V(j[3])-V(j[2]); n=np.cross(ax/np.linalg.norm(ax),[1,0,0]); n=n if n[2]<0 else -n
    d=smin(d,ell(P,V(j[2])+.62*ax+n*.0045,(r[3]*1.0,r[3]*1.35,r[3]*.86)),.008)
    for k in (0,1):
        m=(V(j[k])+V(j[k+1]))/2; d=smin(d,ell(P,m+V([0,0,-.0055]),(r[k+1]*.86,.030,r[k+1]*.80)),.012)
    d=smin(d,np.linalg.norm(P-V(j[1])-V([0,0,.0022]),axis=-1)-r[1]*.97,.006)
    return d
def nail_frame(j,r,thumb=False):
    ax=V(j[3])-V(j[2]);ax/=np.linalg.norm(ax)
    up=V([-.62,-.25,.74]) if thumb else V([0,0,1.]); up=up-ax*(up@ax); up/=np.linalg.norm(up)
    return ax,up,np.cross(ax,up)
def sdf(P,fine=False):
    x,y,z=P[...,0],P[...,1],P[...,2]
    # wrist: ellipse of the sleeve's last ring
    w=(np.sqrt(x*x+(z*.071/.0433)**2)-.071*(1-.75*sm((y-.030)/.110)))*.80; w=np.maximum(w,y-.140)
    # palm: four metacarpals in one slab, arched across
    d=w
    for i,(cx,cy) in enumerate([(-.036,.022),(-.012,.016),(.012,.016),(.036,.022)]):
        top=F[i][0]; arch=(.004,.007,.005,-.001)[i]
        d=smin(d,seg(P,(cx,cy,.002),(top[0]*.97,top[1]-.018,arch),.0325,(.0300,.0305,.0290,.0265)[i],.98),.030 if i else .045)
    d=smin(d,seg(P,(-.040,.074,-.018),(-.098,.128,-.026),.034,.029),.024)       # thenar
    d=smin(d,seg(P,(.044,.066,-.012),(.068,.160,-.014),.030,.026),.024)         # little-finger pad
    d=smin(d,seg(P,(-.060,.212,-.012),(.062,.206,-.014),.022,.019),.020)        # pads under the fingers
    d=-smin(-d,ell(P,(-.004,.128,-.074),(.044,.066,.036)),.022)                 # hollow of the palm
    # thumb
    t=seg(P,TH[0],TH[1],TR[0],TR[1],.95); t=smin(t,seg(P,TH[1],TH[2],TR[1],TR[2],.92,.0010),.006)
    t=smin(t,seg(P,TH[2],TH[3],TR[2],TR[3],.84),.006)
    d=smin(d,t,.026)
    d=smin(d,seg(P,(-.112,.140,-.012),(-.078,.208,-.006),.012,.014,.8),.026)    # web of the thumb
    f=None
    for i in range(4):
        e=finger(P,F[i],R[i],fine); f=e if f is None else np.minimum(f,e)
    d=smin(d,f,.013)
    for i in range(3):                                                          # webs between the fingers
        a,b=V(F[i][0]),V(F[i+1][0]); m=(a+b)/2+V([0,.004,-.005]); d=smin(d,ell(P,m,(.017,.020,.017)),.012)
    for i in range(4):                                                          # knuckles
        c=V(F[i][0])+V([0,-.004,.0075]); d=smin(d,np.linalg.norm(P-c,axis=-1)-R[i][0]*.86,.010)
    if fine: d=d-relief(P)
    return d
def relief(P):
    x,y,z=P[...,0],P[...,1],P[...,2]; h=np.zeros_like(x)
    g=lambda s,w: np.exp(-(s/w)**2)
    for i in range(4):
        for k,(depth,w) in ((1,(.0011,.0022)),(2,(.0009,.0020))):
            c=V(F[i][k]); ax=V(F[i][k+1])-V(F[i][k-1]); ax/=np.linalg.norm(ax); s=(P-c)@ax
            near=g(np.linalg.norm(P-c,axis=-1),.034); palm=sm((c[2]-z-.004)/.010); back=sm((z-c[2]-.006)/.010)
            h-=near*palm*depth*(g(s,w)+ (.6*g(s-.0065,w) if k==1 else 0))
            h-=near*back*.00055*(g(s-.0050,.0016)+g(s,.0016)+g(s+.0050,.0016))
        c=V(F[i][0])+V([0,.024,0]); near=g(np.linalg.norm(P-c,axis=-1),.036); h-=near*sm((-z-.006)/.010)*.0011*g(y-c[1]-.0*x,.0022)
        # tendon to the knuckle
        a=V([(-.024,-.008,.009,.025)[i],.050,0]);b=V(F[i][0]);t=np.clip((y-a[1])/(b[1]-a[1]),0,1); lx=a[0]+(b[0]-a[0])*t
        h+=.0017*g(x-lx,.0060)*sm((z-.012)/.012)*np.sin(np.pi*np.clip((y-.085)/.165,0,1))**1.0
    palm=sm((-z-.012)/.010)
    # heart, head and life lines
    h-=palm*.0012*g(y-(.196-.10*np.clip(x+.035,0,1)-1.2*np.clip(x+.035,0,1)**2+0),.0022)*sm((x+.045)/.012)*sm((.092-x)/.012)
    h-=palm*.0012*g(y-(.170-.28*(x+.080)-.4*(x+.08)**2),.0022)*sm((x+.092)/.012)*sm((.052-x)/.015)
    q=np.sqrt((x+.108)**2+((y-.085)*.78)**2); h-=palm*.0014*g(q-.072,.0024)*sm((y-.035)/.02)*sm((.170-y)/.012)*sm((x+.092)/.01)
    for yy in (.030,.038): h-=sm((-z-.012)/.010)*.0008*g(y-yy-.25*x*x,.0018)
    c=V(TH[2]);ax=V(TH[3])-V(TH[1]);ax/=np.linalg.norm(ax);s=(P-c)@ax;near=g(np.linalg.norm(P-c,axis=-1),.036)
    n=V([.62,.25,-.74]);side=(P-c)@n
    h-=near*(sm((side-.006)/.01)*.0011*g(s,.0022)+sm((-side-.008)/.01)*.0006*(g(s-.005,.0017)+g(s,.0017)+g(s+.005,.0017)))
    # nails: a groove round a slightly raised, flat plate
    for j,r,th in [(F[i],R[i],False) for i in range(4)]+[(TH,TR,True)]:
        ax,up,rt=nail_frame(j,r,th); c=V(j[2])+(V(j[3])-V(j[2]))*(.80 if not th else .78); q=P-c
        a=(q@ax)/(r[3]*1.02); b=(q@rt)/(r[3]*.80); top=sm((q@up-.002)/.006)
        e=(np.abs(a)**3+np.abs(b)**3)**(1/3)
        h+=top*(.0009*sm((1-e)/.12)-.0010*g(e-1.06,.10)*(a<.75))
    return h
def mesh(vox,fine,name):
    lo=V([-.235,-.035,-.105]);hi=V([.135,.505,.075]);n=np.ceil((hi-lo)/vox).astype(int)
    ax=[lo[k]+vox*np.arange(n[k]) for k in range(3)]
    A=np.empty(n,np.float32)
    for i in range(0,n[0],24):
        X,Y,Z=np.meshgrid(ax[0][i:i+24],ax[1],ax[2],indexing='ij');A[i:i+24]=sdf(np.stack([X,Y,Z],-1),fine)
    g=vdb.FloatGrid(1.0);g.copyFromArray(np.clip(A,-6*vox,6*vox));g.transform=vdb.createLinearTransform(vox)
    p,t,q=g.convertToPolygons(isovalue=0.0,adaptivity=0.0); p=p+lo
    f=[tuple(int(k) for k in r) for r in q]+[tuple(int(k) for k in r) for r in t]
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,v)) for v in p],[],f);me.update()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    for l in me.polygons:l.use_smooth=True
    return o
def tint(P):
    "Linear skin colour: warmer pads, knuckles and creases, paler nails."
    x,y,z=P[...,0],P[...,1],P[...,2]; C=np.ones(P.shape)*V([.694,.402,.258])
    warm=np.zeros_like(x)
    for j,r in zip(F+[TH],R+[TR]):
        warm+=.55*np.exp(-(np.linalg.norm(P-V(j[3]),axis=-1)/.030)**2)
        warm+=.30*np.exp(-(np.linalg.norm(P-V(j[1])-V([0,0,.012]),axis=-1)/.022)**2)
    warm+=.35*sm((-z-.012)/.02)*sm((y-.03)/.04); warm=np.clip(warm,0,.8)[...,None]
    C=C*(1-warm*V([.02,.13,.12]))
    for j,r,th in [(F[i],R[i],False) for i in range(4)]+[(TH,TR,True)]:
        ax,up,rt=nail_frame(j,r,th); c=V(j[2])+(V(j[3])-V(j[2]))*(.80 if not th else .78); q=P-c
        a=(q@ax)/(r[3]*1.02); b=(q@rt)/(r[3]*.80); top=sm((q@up-.002)/.004); e=(np.abs(a)**3+np.abs(b)**3)**(1/3)
        k=(top*sm((1.02-e)/.10))[...,None]; C=C*(1-k)+k*V([.745,.470,.365])
        edge=(top*sm((a-.80)/.10)*sm((1.02-e)/.06))[...,None]; C=C*(1-edge)+edge*V([.80,.62,.50])
        moon=(top*np.exp(-((a+.78)/.20)**2-(b/.45)**2)*.5)[...,None]; C=C*(1-moon)+moon*V([.80,.60,.50])
    return C
if __name__=='__main__':
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    hi=mesh(.0016,True,'high');print('HIGH',len(hi.data.polygons))
    from mathutils import Vector
    m=bpy.data.materials.new('skin');m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.69,.40,.26,1);b.inputs['Roughness'].default_value=.7;hi.data.materials.append(m)
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=12;s.cycles.use_denoising=True;s.render.threads_mode='FIXED';s.render.threads=6
    s.render.resolution_x=520;s.render.resolution_y=700
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.8,.85,1);w.node_tree.nodes['Background'].inputs[1].default_value=.55
    bpy.ops.object.camera_add();cam=bpy.context.object;s.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=.60
    T=Vector((-.03,.22,-.01))
    for lab,p,l in [('palm',(0,0,-1),(-.5,.7,-.8)),('back',(0,0,1),(-.5,.7,.8)),('thumb',(-1,.0,-.25),(-.6,.8,-.5)),('front',(-.7,.35,-.8),(-.2,.9,-.9))]:
        for o in [o for o in s.objects if o.type=='LIGHT']:bpy.data.objects.remove(o)
        bpy.ops.object.light_add(type='SUN');L=bpy.context.object;L.data.energy=2.6;L.data.angle=.2;L.rotation_euler=(-Vector(l)).to_track_quat('-Z','Y').to_euler()
        P=Vector(p);cam.location=T+P*2; f=-P.normalized();r=f.cross(Vector((0,1,0))).normalized();u=r.cross(f)
        from mathutils import Matrix
        cam.matrix_world=Matrix.Translation(cam.location)@Matrix((r,u,-f)).transposed().to_4x4()
        s.render.filepath=out+'/'+lab+'.png';bpy.ops.render.render(write_still=True)
