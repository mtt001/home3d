"""Stand the CC0 male (Blender Studio human base meshes v1.4.1, GEO-body_male_realistic) in the site figure's
bind pose and write its surface with one limb label per vertex.
blender --background --factory-startup <bundle.blend> --python body_pose.py -- skeleton.json body.json
Site space: cm, y up, facing -z, his left at -x. Blender: m, z up, facing -y, his left at +x."""
import bpy,sys,json,math
from mathutils import Vector,Matrix
src,out=sys.argv[-2:]
S={b['name']:Vector(b['bind'][12:15]) for b in json.load(open(src))['bones']}
site=lambda v:Vector((-v.x,v.z,v.y))/100
body=bpy.data.objects['GEO-body_male_realistic']
if body.name not in bpy.context.scene.collection.all_objects:bpy.context.scene.collection.objects.link(body)
body.hide_viewport=body.hide_render=False;body.hide_set(False)
for m in list(body.modifiers):
    if m.type=='MULTIRES':m.levels=min(1,m.total_levels)
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(body.evaluated_get(dg));me.transform(body.matrix_world)
o=bpy.data.objects.new('posed',me);bpy.context.scene.collection.objects.link(o)
lo=min(v.co.z for v in me.vertices);mx=sum((v.co.x for v in me.vertices))/len(me.vertices)
me.transform(Matrix.Translation((-mx,0,-lo)))
P=[v.co.copy() for v in me.vertices]
def centre(x,z,r=.06):
    near=[p for p in P if abs(p.x-x)<r and abs(p.z-z)<.015]
    return Vector(((min(p.x for p in near)+max(p.x for p in near))/2,(min(p.y for p in near)+max(p.y for p in near))/2,z))
J={'shoulder':centre(.185,1.33,.03),'elbow':centre(.297,1.085),'wrist':centre(.385,.865),'hip':centre(.095,.88,.05),'knee':centre(.15,.46,.08),'ankle':centre(.205,.08,.05)}
print('J',{k:[round(c,3) for c in v] for k,v in J.items()},'height',max(p.z for p in P))
# Where those joints stand on the site: the leg bone of the site starts low in the thigh, so the hip keeps its own height.
shoulder_y=(site(S['UpperArmL']).y+site(S['UpperArmR']).y)/2
shift=Vector((site(S['Torso']).x,shoulder_y-J['shoulder'].y+.035,.0));grow=1.012
rows=[('spine',Vector((0,J['hip'].y,.95)),Vector((0,J['shoulder'].y,1.42)),None,None),('head',Vector((0,J['shoulder'].y,1.42)),Vector((0,J['shoulder'].y,1.68)),None,None)]
for s,sx in (('L',1),('R',-1)):
    f=lambda k:Vector((J[k].x*sx,J[k].y,J[k].z))
    t={'shoulder':site(S['UpperArm'+s]),'elbow':site(S['LowerArm'+s]),'wrist':site(S['Palm'+s]),'knee':site(S['LowerLeg'+s])}
    t['hip']=Vector((shift.x+J['hip'].x*sx*grow,J['hip'].y+shift.y,J['hip'].z*grow));foot=site(S['Foot'+s]);t['ankle']=Vector((foot.x-.004*sx,foot.y-.018,.08))   # over the heel bone, inside the trouser leg
    rows+=[('upperarm'+s,f('shoulder'),f('elbow'),t['shoulder'],t['elbow']),('forearm'+s,f('elbow'),f('wrist'),t['elbow'],t['wrist']),
           ('hand'+s,f('wrist'),f('wrist')+(f('wrist')-f('elbow')).normalized()*.15,None,None),
           ('thigh'+s,f('hip'),f('knee'),t['hip'],t['knee']),('shin'+s,f('knee'),f('ankle'),t['knee'],t['ankle']),
           ('foot'+s,f('ankle'),f('ankle')+Vector((0,-.14,-.06)),None,None)]
arm=bpy.data.objects.new('rig',bpy.data.armatures.new('rig'));bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm;bpy.ops.object.select_all(action='DESELECT');arm.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
parent={'upperarm':'spine','forearm':'upperarm','hand':'forearm','thigh':'spine','shin':'thigh','foot':'shin','head':'spine'}
for n,h,t,_,_ in rows:
    b=arm.data.edit_bones.new(n);b.head=h;b.tail=t
bpy.ops.object.mode_set(mode='OBJECT')
o.select_set(True);bpy.context.view_layer.objects.active=arm;bpy.ops.object.parent_set(type='ARMATURE_AUTO')
names=[g.name for g in o.vertex_groups]
wt=[{names[g.group]:g.weight for g in v.groups if g.weight>1e-3} for v in me.vertices]
print('unweighted',sum(1 for w in wt if not w))
# Blend plain matrices ourselves: along the bone the length of his limb, across it the size of the body.
M={}
for n,h,t,H,T in rows:
    if H is None:M[n]=Matrix.Translation(shift)@Matrix.Scale(grow,4);continue
    a,b=(t-h),(T-H);q=a.rotation_difference(b).to_matrix().to_4x4();u=a.normalized();k=b.length/a.length
    stretch=Matrix.Identity(4)
    for i in range(3):
        for j in range(3):stretch[i][j]=(grow if i==j else 0)+(k-grow)*u[i]*u[j]
    M[n]=Matrix.Translation(H)@q@stretch@Matrix.Translation(-h);print(n,'length x',round(k,3))
for s in 'LR':
    M['hand'+s]=M['forearm'+s];M['foot'+s]=M['shin'+s]
pos=[];label=[]
for p,w in zip(P,wt):
    total=sum(w.values()) or 1;q=Vector((0,0,0))
    for n,x in w.items():q+=(M[n]@p)*(x/total)
    if not w:q=M['spine']@p
    pos.append([round(-q.x*100,3),round(q.z*100,3),round(q.y*100,3)]);label.append({n:round(x/total,3) for n,x in w.items()} or {'spine':1})
me.calc_loop_triangles()
json.dump({'pos':pos,'label':label,'tri':[list(t.vertices) for t in me.loop_triangles]},open(out,'w'))
print('verts',len(pos),'tris',len(me.loop_triangles))
