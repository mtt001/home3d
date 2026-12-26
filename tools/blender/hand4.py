"""Owner's right hand after his own photos (12/26): broad fingers and tips, short wide nails, wrinkled
knuckles. The fingers are sculpted spread and unspread() puts them back on the live joints. Sculpted as one continuous surface (Lead, 12/26). Palm-local units (1 = 35.2 cm):
+Y to the fingertips, -Z the palm side, -X the thumb. Joints are the live rig's bind joints."""
import bpy, sys, numpy as np, openvdb as vdb
out=sys.argv[sys.argv.index('--')+1]
V=np.array
# joints (MCP, PIP, DIP), tip point, radii at each
F=[ [(-.0751,.241,0),(-.0792,.3322,-.0068),(-.0824,.4027,-.0211),(-.0840,.4430,-.0365)],
    [(-.0261,.241,0),(-.0261,.3430,-.0097),(-.0261,.4210,-.0297),(-.0261,.4660,-.0510)],
    [(.0250,.241,0),(.0283,.3357,-.0105),(.0309,.4073,-.0323),(.0322,.4470,-.0540)],
    [(.0729,.241,0),(.0778,.3158,-.0100),(.0814,.3714,-.0305),(.0829,.3930,-.0470)] ]
R=[(.0262,.0266,.0234,.0208),(.0264,.0272,.0238,.0212),(.0252,.0254,.0224,.0200),(.0222,.0220,.0194,.0174)]
TH=[(-.060,.070,-.020),(-.1293,.1446,-.0189),(-.1660,.2150,-.0240),(-.1870,.2620,-.0270)]
TR=(.038,.0305,.0288,.0262)
F0=F; SPREAD=[.15,.03,-.10,-.24]
def about(P,c,t): # rotate about the Z axis through c
    q=P-V(c); k,n=np.cos(t),np.sin(t); t=np.asarray(t)
    return np.stack([c[0]+k*q[...,0]-n*q[...,1],c[1]+n*q[...,0]+k*q[...,1],P[...,2]],-1)
F=[[f[0]]+[tuple(about(V(q),f[0],t)) for q in f[1:]] for f,t in zip(F0,SPREAD)]
def sm(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def seg(P,a,b,ra,rb,flat=1.,waist=0.):
    a=V(a);b=V(b);d=b-a;t=np.clip(((P-a)@d)/(d@d),0,1)
    q=P-(a+t[...,None]*d); q=q*V([1,1,1/flat])
    return np.linalg.norm(q,axis=-1)-(ra+(rb-ra)*t-waist*np.sin(np.pi*t))
def ell(P,c,r):
    q=(P-V(c))/V(r); k=np.linalg.norm(q,axis=-1); return (k-1)*min(r)
def finger(P,j,r,fine):
    d=seg(P,j[0],j[1],r[0],r[1],.96,.0020)
    d=smin(d,seg(P,j[1],j[2],r[1],r[2],.95,.0016),.004)
    d=smin(d,seg(P,j[2],j[3],r[2],r[3],.92),.004)
    # pulp of the fingertip and the soft pads between the creases
    ax=V(j[3])-V(j[2]); n=np.cross(ax/np.linalg.norm(ax),[1,0,0]); n=n if n[2]<0 else -n
    d=smin(d,ell(P,V(j[2])+.62*ax+n*.0045,(r[3]*1.02,r[3]*1.30,r[3]*.90)),.008)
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
    d=smin(d,seg(P,(-.044,.076,-.020),(-.098,.128,-.028),.039,.032),.024)       # thenar
    d=smin(d,seg(P,(.050,.072,-.013),(.072,.165,-.014),.033,.028),.024)         # little-finger pad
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
        a,b=V(F[i][0]),V(F[i+1][0]); m=(a+b)/2+V([0,.002,-.005]); d=smin(d,ell(P,m,(.017,.020,.017)),.012)
    for i in range(4):                                                          # knuckles
        c=V(F[i][0])+V([0,-.004,.0075]); d=smin(d,np.linalg.norm(P-c,axis=-1)-R[i][0]*.86,.010)
    if fine: d=d-relief(P)
    return d
def noise(P,f,seed=0): # cheap smooth noise, about -1..1
    x,y,z=P[...,0]*f,P[...,1]*f,P[...,2]*f; a=seed*1.7
    return (np.sin(x*1.0+1.3*np.sin(y*.7+a)+a)*np.sin(y*1.1+1.1*np.sin(z*.9+a))+np.sin(z*1.2+y*.6+1.7*np.sin(x*.8-a)))*.5
# palm lines as they run in his photo, in palm units: (depth, points)
LINES=[(.0017,V([[.098,.183],[.070,.184],[.035,.192],[.005,.208],[-.020,.226],[-.036,.243]])),      # heart
       (.0014,V([[-.076,.207],[-.050,.196],[-.022,.176],[.004,.152],[.026,.126]])),                 # head
       (.0017,V([[-.080,.209],[-.052,.190],[-.026,.160],[-.012,.124],[-.010,.088],[-.020,.056],[-.034,.034]])), # life
       (.0009,V([[-.004,.150],[.002,.116],[-.002,.082],[-.012,.052]])),
       (.0009,V([[-.050,.186],[-.074,.184],[-.098,.176]])),(.0008,V([[-.042,.172],[-.068,.170],[-.096,.166]])),(.0007,V([[-.052,.200],[-.076,.198],[-.092,.190]])),
       (.0007,V([[.060,.120],[.040,.104],[.022,.096]])),(.0007,V([[.070,.092],[.046,.078],[.024,.072]])),(.0006,V([[.066,.066],[.044,.056],[.022,.052]]))]
def poly(P,pts):
    q=pts; best=np.full(P.shape[:-1],9.); n=len(q)-1
    for k in range(n):
        a,b=q[k],q[k+1];d=b-a;t=np.clip(((P[...,:2]-a)@d)/(d@d),0,1); u=(k+t)/n
        dd=np.linalg.norm(P[...,:2]-(a+t[...,None]*d),axis=-1)+.004*np.maximum(0,(np.abs(u-.5)-.40)/.10)**2; best=np.minimum(best,dd)
    return best
def nails(P):
    for j,r,th in [(F[i],R[i],False) for i in range(4)]+[(TH,TR,True)]:
        ax,up,rt=nail_frame(j,r,th); c=V(j[2])+(V(j[3])-V(j[2]))*(.92 if not th else .84); q=P-c
        a=(q@ax)/(r[3]*(.70 if not th else .78)); b=(q@rt)/(r[3]*.74); top=sm((q@up-.003)/.006)
        yield a,b,top,(np.abs(a)**3.2+np.abs(b)**3.2)**(1/3.2)
def relief(P):
    x,y,z=P[...,0],P[...,1],P[...,2]; h=np.zeros_like(x); g=lambda s,w: np.exp(-(s/w)**2)
    wob=.0011*noise(P,170); fine=noise(P,900,2)
    for i in range(4):
        for k in (1,2):
            c=V(F[i][k]); ax=V(F[i][k+1])-V(F[i][k-1]); ax/=np.linalg.norm(ax); q=P-c; s=q@ax; t=q[...,0]-ax[0]*s
            near=g(np.linalg.norm(q,axis=-1),.036); palm=sm((c[2]-z-.004)/.010); back=sm((z-c[2]-.007)/.009)
            h-=near*palm*(.0012 if k==1 else .0010)*(g(s+wob,.0020)+(.6*g(s-.0068+wob,.0017) if k==1 else 0))
            if k==1:   # the oval, folded pad over the middle joint
                e=np.sqrt((s/.0150)**2+(t/(R[i][1]*.92))**2); arc=np.clip(np.abs(s)/.012,0,1)
                h+=near*back*.0019*np.exp(-(e/.85)**4)
                h-=near*back*.0024*(g(e-1.02+30*wob,.085)*(.35+.65*arc)+.75*g(e-1.32+30*wob,.075)*arc+.5*g(e-1.62+30*wob,.075)*arc)
                h-=near*back*.0015*(g(s+wob*1.5,.0011)+g(s-.0052+wob*2,.0010)+g(s+.0050-wob*2,.0010))*(e<1)
            else:
                for o in (-.0075,-.0035,.0004,.0043,.0080): h-=near*back*.0015*g(s-o+wob*1.3,.0012)
        c=V(F[i][0]);ax=V(F[i][1])-c;ax/=np.linalg.norm(ax);s=(P-c)@ax
        h-=g(np.linalg.norm(P-c-ax*.026,axis=-1),.036)*sm((-z-.006)/.010)*.0012*g(s-.027+wob,.0021)
        # soft tendon, clearest on the middle and ring fingers
        a=V([(-.020,-.006,.010,.024)[i],.060,0]);b=V(F[i][0]);u=np.clip((y-a[1])/(b[1]-a[1]),0,1); lx=a[0]+(b[0]-a[0])*u
        h+=(.0009,.0021,.0019,.0009)[i]*g(x-lx,.0068)*sm((z-.012)/.012)*np.sin(np.pi*np.clip((y-.080)/.170,0,1))
        # loose skin over the knuckle
        near=g(np.linalg.norm(P-V(F[i][0])-V([0,0,.020]),axis=-1),.026)*sm((z-.010)/.010)
        for o in (-.010,-.004,.003,.009): h-=near*.0003*g(y-F[i][0][1]-o+wob*2,.0012)
    palm=sm((-z-.010)/.010); back=sm((z-.008)/.012)*sm((.250-y)/.02)
    for depth,pts in LINES: h-=palm*depth*g(poly(P,pts)+.4*wob,.0019)
    h-=palm*sm((.215-y)/.02)*.00022*np.clip(noise(P*V([1.5,.8,1])+.004*noise(P,60,5)[...,None],240,4)-.15,0,1)       # small folds of the palm
    h-=back*.00026*np.clip(noise(P*V([.8,1.5,1])+.005*noise(P,75,6)[...,None],330,1)-.1,0,1)                        # fine folds across the back
    for yy in (.026,.034): h-=sm((-z-.012)/.010)*.0008*g(y-yy-.25*x*x+wob,.0017)
    c=V(TH[2]);ax=V(TH[3])-V(TH[1]);ax/=np.linalg.norm(ax);s=(P-c)@ax;near=g(np.linalg.norm(P-c,axis=-1),.036); side=(P-c)@V([.62,.25,-.74])
    h-=near*sm((side-.006)/.01)*.0012*(g(s+wob,.0021)+.4*g(s+.008+wob,.0017))
    for o in (-.008,-.003,.002,.007): h-=near*sm((-side-.008)/.01)*.0007*g(s-o+wob*1.3,.0013)
    on=np.zeros_like(x)
    for a,b,top,e in nails(P):
        k=top*sm((1.10-e)/.10); on=np.maximum(on,k); h=h*(1-k)+k*.0006
        h-=top*.0011*g(e-1.10,.09)*(a<.72)
    return h+.00006*fine*(1-on)
def mesh(vox,fine,name):
    lo=V([-.245,-.035,-.110]);hi=V([.185,.505,.078]);n=np.ceil((hi-lo)/vox).astype(int)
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
    "Linear skin colour. The wrist is the arm's colour; the palm is pinker, the tips redder, folds darker."
    x,y,z=P[...,0],P[...,1],P[...,2]; g=lambda s,w: np.exp(-(s/w)**2); C=np.ones(P.shape)*V([.694,.402,.258]); up=sm((y-.03)/.05)
    k=(up*sm((-z-.004)/.02))[...,None]; C=C*(1-k)+k*V([.735,.405,.290])
    k=(up*sm((z-.004)/.02))[...,None]; C=C*(1-.55*k)+.55*k*V([.610,.335,.200])
    tip=np.zeros_like(x);jn=np.zeros_like(x)
    for j,r in zip(F+[TH],R+[TR]):
        tip=np.maximum(tip,g(np.linalg.norm(P-V(j[3]),axis=-1),.034)); jn=np.maximum(jn,g(np.linalg.norm(P-V(j[1])-V([0,0,.014]),axis=-1),.018))
    C=C*(1-.60*tip[...,None])+.60*tip[...,None]*V([.760,.350,.262]); C=C*(1-.22*jn[...,None]*V([.4,1,1]))
    C=C*(1+.05*noise(P,95,3)[...,None])
    f=np.clip(-relief(P)/.0011,0,1)[...,None]; C=C*(1-f*V([.30,.42,.45]))
    for a,b,top,e in nails(P):
        k=(top*sm((1.06-e)/.08))[...,None]; C=C*(1-k)+k*V([.705,.405,.300])
        w=(top*sm((a-.84)/.08)*sm((1.06-e)/.06))[...,None]; C=C*(1-w)+w*V([.800,.640,.500])
        w=(top*np.exp(-((a+.80)/.16)**2-(b/.5)**2)*.35)[...,None]; C=C*(1-w)+w*V([.78,.55,.44])
    return C
def unspread(P,share,N=None):
    "Skin the spread sculpt back to the live joints. share: how much each finger owns every vertex."
    out=P+sum(share[:,i:i+1]*(about(P,F0[i][0],-SPREAD[i])-P) for i in range(4))
    if N is None: return out
    n=N+sum(share[:,i:i+1]*(about(N,(0,0,0),-SPREAD[i])-N) for i in range(4)); return out,n/np.linalg.norm(n,axis=1,keepdims=True)
if __name__=='__main__':
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    hi=mesh(.0012,True,'high');print('HIGH',len(hi.data.polygons))
    from mathutils import Vector
    m=bpy.data.materials.new('skin');m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.69,.40,.26,1);b.inputs['Roughness'].default_value=.7;hi.data.materials.append(m)
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=12;s.cycles.use_denoising=True;s.render.threads_mode='FIXED';s.render.threads=6
    s.render.resolution_x=520;s.render.resolution_y=700
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.8,.85,1);w.node_tree.nodes['Background'].inputs[1].default_value=.55
    bpy.ops.object.camera_add();cam=bpy.context.object;s.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=.60
    T=Vector((-.03,.23,-.01))
    for lab,p,l in [('palm',(0,0,-1),(-.5,.7,-.8)),('back',(0,0,1),(-.5,.7,.8)),('thumb',(-1,.0,-.25),(-.6,.8,-.5)),('front',(-.7,.35,-.8),(-.2,.9,-.9))]:
        for o in [o for o in s.objects if o.type=='LIGHT']:bpy.data.objects.remove(o)
        bpy.ops.object.light_add(type='SUN');L=bpy.context.object;L.data.energy=2.6;L.data.angle=.2;L.rotation_euler=(-Vector(l)).to_track_quat('-Z','Y').to_euler()
        P=Vector(p);cam.location=T+P*2; f=-P.normalized();r=f.cross(Vector((0,1,0))).normalized();u=r.cross(f)
        from mathutils import Matrix
        cam.matrix_world=Matrix.Translation(cam.location)@Matrix((r,u,-f)).transposed().to_4x4()
        s.render.filepath=out+'/'+lab+'.png';bpy.ops.render.render(write_still=True)
