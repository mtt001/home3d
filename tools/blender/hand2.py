"""Independent right-hand sculpt. Coordinates are normalized palm-local units."""
import bpy, math, sys
from mathutils import Vector
out=sys.argv[sys.argv.index('--')+1]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
parts=[]
def ell(center,scale,tilt=0):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,location=center)
 o=bpy.context.object;o.scale=scale;o.rotation_euler.z=tilt
 bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
 parts.append(o);return o
# +Y points toward fingertips; -Z is the palm surface.
ell((0,.105,0),(.103,.155,.041))
ell((0,-.035,0),(.064,.10,.039))
ell((-.055,.115,-.018),(.047,.087,.033),.24)
ell((.062,.12,-.012),(.04,.086,.028),-.1)
def digit(start,end,r,bend):
 verts=[];faces=[];N=32;M=64
 start=Vector(start);end=Vector(end)
 for j in range(M+1):
  t=j/M
  c=start.lerp(end,t)+Vector((0,0,-bend*t*t))
  cap=math.sqrt(max(.00001,1-((max(0,t-.86))/.14)**2))
  joint=1+.035*math.cos(4*math.pi*t)
  rad=r*(1-.22*t)*cap*joint
  for k in range(N):
   a=2*math.pi*k/N
   verts.append(tuple(c+Vector((rad*math.cos(a),0,rad*.88*math.sin(a)))))
 for j in range(M):
  for k in range(N):
   a=j*N+k;b=j*N+(k+1)%N
   faces.append((a,b,b+N,a+N))
 faces.extend([tuple(range(N-1,-1,-1)),tuple(M*N+k for k in range(N))])
 me=bpy.data.meshes.new('Swept digit');me.from_pydata(verts,[],faces);me.update()
 o=bpy.data.objects.new('Digit',me);bpy.context.collection.objects.link(o);parts.append(o)
for x,length,r in [(-.069,.218,.022),(-.024,.244,.022),(.023,.227,.021),(.067,.18,.019)]:
 digit((x,.205,.002),(x*1.16,.24+length,.002),r,.014)
digit((-.065,.095,-.018),(-.153,.235,-.058),.029,.008)
# Longer forearm transition
ell((0,-.13,0),(.067,.17,.041))
bpy.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join()
skin=bpy.context.object;skin.name='Independent high skin'
skin.data.remesh_voxel_size=.002
bpy.ops.object.voxel_remesh()
sm=skin.modifiers.new('Organic union','SMOOTH');sm.factor=1.1;sm.iterations=24
bpy.ops.object.modifier_apply(modifier=sm.name)
for p in skin.data.polygons:p.use_smooth=True
mat=bpy.data.materials.new('Skin');mat.diffuse_color=(.69,.40,.26,1);mat.use_nodes=True;mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.69,.40,.26,1);skin.data.materials.append(mat)
nailmat=bpy.data.materials.new('Nail plate');nailmat.use_nodes=True
bs=nailmat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.76,.49,.39,1);bs.inputs['Roughness'].default_value=.48
for x,length,r in [(-.069,.218,.022),(-.024,.244,.022),(.023,.227,.021),(.067,.18,.019)]:
 bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,location=(x*1.15,.24+length-.022,-.014+.014+r*.56))
 o=bpy.context.object;o.name='Nail plate';o.scale=(r*.60,.017,.0025);o.data.materials.append(nailmat)
 for p in o.data.polygons:p.use_smooth=True
import bmesh,json
bm=bmesh.new();bm.from_mesh(skin.data)
print('TOPOLOGY',json.dumps({'vertices':len(bm.verts),'edges':len(bm.edges),'faces':len(bm.faces),'nonmanifold':sum(not e.is_manifold for e in bm.edges),'euler':len(bm.verts)-len(bm.edges)+len(bm.faces)}))
bm.free()
# Orthographic diagnostic renders from each side.
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=8;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=2
scene.render.resolution_x=600;scene.render.resolution_y=700;scene.render.resolution_percentage=100
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=.88
for loc,power in [((-.5,.4,-.7),35),((.5,.2,.7),45)]:
 bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=.8;o.rotation_euler=(Vector((0,.15,0))-o.location).to_track_quat('-Z','Y').to_euler()
for label,z in [('palm',-1),('back',1),('oblique',1)]:
 cam.location=(0,.14,z);cam.rotation_euler=(0,math.pi if z<0 else 0,0)
 if label=='oblique':
  cam.location=(.45,.14,1);cam.rotation_euler=(Vector((0,.14,0))-cam.location).to_track_quat('-Z','Y').to_euler()
 scene.render.filepath=out+'/'+label+'.png';bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=out+'/high.blend')
