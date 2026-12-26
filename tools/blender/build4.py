"""Low mesh, joint weights, UVs and 1024 px maps for the hand of hand4.py. Args: outdir names.json"""
import bpy, sys, os, json, bmesh, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from hand4 import *
out,names_file=sys.argv[sys.argv.index('--')+1:]
names=json.load(open(names_file))['names']+['Thumb2R']
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
hi=mesh(.0012,True,'high'); lo=mesh(.0022,False,'low')
def active(o):
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
active(lo)
bm=bmesh.new();bm.from_mesh(lo.data)
bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,.002,0),plane_no=(0,1,0),clear_inner=True)
bmesh.ops.triangulate(bm,faces=bm.faces[:]);bm.to_mesh(lo.data);bm.free()
# keep detail where the fingers bend: denser there
g=lo.vertex_groups.new(name='keep')
P=np.array([v.co for v in lo.data.vertices])
k=np.zeros(len(P));k=np.maximum(k,.35*(P[:,1]>.24))
for i in range(4):
    for n in (0,1,2):k=np.maximum(k,np.exp(-(np.linalg.norm(P-V(F[i][n]),axis=1)/.026)**2))
    k=np.maximum(k,np.exp(-(np.linalg.norm(P-V(F[i][3]),axis=1)/.030)**4))
k=np.maximum(k,np.exp(-(np.linalg.norm(P-V(TH[3]),axis=1)/.036)**4));k=np.maximum(k,.8*np.exp(-(np.linalg.norm(P-V(TH[1]),axis=1)/.034)**2))
for i,w in enumerate(k):g.add([i],float(w),'REPLACE')
m=lo.modifiers.new('d','DECIMATE');m.ratio=3390/len(lo.data.polygons);m.vertex_group='keep';m.invert_vertex_group=True;m.vertex_group_factor=.35
bpy.ops.object.modifier_apply(modifier='d'); lo.vertex_groups.clear()
for p in lo.data.polygons:p.use_smooth=True
vol=sum(np.dot(np.array(lo.data.vertices[p.vertices[0]].co),np.cross(np.array(lo.data.vertices[p.vertices[1]].co),np.array(lo.data.vertices[p.vertices[2]].co))) for p in lo.data.polygons)
bm=bmesh.new();bm.from_mesh(lo.data);print('LOW',len(bm.faces),'verts',len(bm.verts),'open edges',sum(e.is_boundary for e in bm.edges),'bad',sum((not e.is_manifold and not e.is_boundary) for e in bm.edges),'volume',round(float(vol),4));bm.free()
# maps
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.4,island_margin=.012);bpy.ops.object.mode_set(mode='OBJECT')
HP=np.array([v.co for v in hi.data.vertices]);col=hi.data.color_attributes.new('tint','FLOAT_COLOR','POINT')
C=np.concatenate([tint(HP),np.ones((len(HP),1))],1).astype(np.float32);col.data.foreach_set('color',C.ravel())
hm=bpy.data.materials.new('h');hm.use_nodes=True;nt=hm.node_tree;nt.nodes.clear()
at=nt.nodes.new('ShaderNodeAttribute');at.attribute_name='tint';em=nt.nodes.new('ShaderNodeEmission');mo=nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(at.outputs['Color'],em.inputs['Color']);nt.links.new(em.outputs[0],mo.inputs[0]);hi.data.materials.append(hm)
lm=bpy.data.materials.new('l');lm.use_nodes=True;lo.data.materials.append(lm);node=lm.node_tree.nodes.new('ShaderNodeTexImage')
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=24;s.render.threads_mode='FIXED';s.render.threads=6
b=s.render.bake;b.use_selected_to_active=True;b.cage_extrusion=.0024;b.max_ray_distance=.006;b.margin=10
hi.select_set(True);lo.select_set(True);bpy.context.view_layer.objects.active=lo
px={}
for name,typ in (('normal','NORMAL'),('tint','EMIT'),('ao','AO')):
    im=bpy.data.images.new(name,1024,1024,alpha=False,float_buffer=(name=='tint'));im.colorspace_settings.name='Non-Color';node.image=im;lm.node_tree.nodes.active=node
    bpy.ops.object.bake(type=typ);a=np.empty(1024*1024*4,np.float32);im.pixels.foreach_get(a);px[name]=a.reshape(-1,4)
lin=px['tint'][:,:3]*(.72+.28*px['ao'][:,:3]); srgb=np.where(lin<.0031308,lin*12.92,1.055*np.power(np.maximum(lin,1e-6),1/2.4)-.055)
def save(name,rgb):
    im=bpy.data.images.new(name+'_o',1024,1024,alpha=False);im.colorspace_settings.name='Non-Color'
    a=np.concatenate([np.clip(rgb,0,1),np.ones((len(rgb),1))],1).astype(np.float32);im.pixels.foreach_set(a.ravel())
    im.filepath_raw=out+'/'+name+'.jpg';im.file_format='JPEG';im.save(quality=90)
save('normal',px['normal'][:,:3]);save('color',srgb)
# weights: every joint bends over a band as wide as the finger is thick
P=np.array([v.co for v in lo.data.vertices]);W=np.zeros((len(P),len(names)));ix={n:i for i,n in enumerate(names)}
D=np.stack([finger(P,F[i],R[i],False) for i in range(4)],1);u=np.exp(-(D-D.min(1,keepdims=True))/.0045);u/=u.sum(1,keepdims=True)
mid=sm((P[:,1]-.185)/.055)
base=np.zeros_like(W);base[:,ix['PalmR']]=1-mid;base[:,ix['MiddleHandR']]=mid
W[:]=0;palmshare=np.zeros(len(P))
for i in range(4):
    j=[V(q) for q in F[i]];g=[]
    for k in range(3):
        a=(j[k+1]-j[k])/np.linalg.norm(j[k+1]-j[k]); a0=a if k==0 else (j[k]-j[k-1])/np.linalg.norm(j[k]-j[k-1]); ax=(a+a0)/np.linalg.norm(a+a0)
        h=R[i][k]*(1.0 if k==0 else .72); off=.010 if k==0 else 0
        g.append(sm(((P-j[k])@ax-off+h)/(2*h)))
    a,b_,c=g; b_=b_*a; c=c*b_
    for n,w in (('a',a-b_),('b',b_-c),('c',c)):W[:,ix[f'fseg-r-{i}-{n}']]+=u[:,i]*w
    palmshare+=u[:,i]*(1-a)
W+=base*palmshare[:,None]
tx=(V(TH[3])-V(TH[1]));tx/=np.linalg.norm(tx);td=seg(P,TH[1],TH[3],TR[1],TR[3]);inthumb=np.clip(1-(td)/.02,0,1)*(P[:,0]<-.085)
t=sm(((P-V(TH[1]))@tx+.026)/.056)*sm(inthumb);W*=(1-t)[:,None];a2=V(TH[3])-V(TH[2]);a2/=np.linalg.norm(a2);t2=t*sm(((P-V(TH[2]))@a2+.020)/.040);W[:,ix['Thumb1R']]+=t-t2;W[:,ix['Thumb2R']]+=t2
order=np.argsort(-W,1)[:,:4];ww=np.take_along_axis(W,order,1);ww[ww<.01]=0;ww/=ww.sum(1,keepdims=True)
share=np.stack([sum(W[:,ix[f'fseg-r-{i}-{n}']] for n in 'abc') for i in range(4)],1)
P=unspread(P,share)
def back(i,n): return unspread(P[i:i+1],share[i:i+1],np.array([list(n)]))[1][0].tolist()
# the last ring tucks just inside the sleeve
q=P.copy();t=sm((.020-P[:,1])/.018);rad=np.sqrt(P[:,0]**2+(P[:,2]*.071/.0433)**2);f=1+t*(np.minimum(1,.0685/np.maximum(rad,1e-6))-1);q[:,0]*=f;q[:,2]*=f
lo.data.calc_tangents();uv=lo.data.uv_layers.active.data
key={};verts=[];idx=[]
for l in lo.data.loops:
    kk=(l.vertex_index,round(uv[l.index].uv[0],5),round(uv[l.index].uv[1],5),tuple(round(c,2) for c in l.tangent),l.bitangent_sign)
    if kk not in key:
        key[kk]=len(verts);i=l.vertex_index
        verts.append(dict(p=q[i].tolist(),n=back(i,l.normal),uv=[uv[l.index].uv[0],1-uv[l.index].uv[1]],t=back(i,l.tangent)+[l.bitangent_sign],j=order[i].tolist(),w=ww[i].tolist()))
    idx.append(key[kk])
json.dump(dict(vertices=verts,indices=idx),open(out+'/hand.json','w'));print('OUT',len(verts),len(idx)//3)
bpy.ops.wm.save_as_mainfile(filepath=out+'/hand4.blend')
