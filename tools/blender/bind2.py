"""Bind independent low skin to the rest GLB armature only."""
import bpy,sys,math,json
from mathutils import Vector, Matrix
low,rest,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=low)
skin=bpy.data.objects['Independent high skin']
bpy.ops.object.select_all(action='DESELECT');skin.select_set(True);bpy.context.view_layer.objects.active=skin
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
# Sculpt coordinates are glTF Y-up. Blender imports glTF as Z-up.
skin.data.transform(Matrix.Rotation(math.pi/2,4,'X'))
before=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=rest)
new=set(bpy.data.objects)-before
rig=next(o for o in new if o.type=='ARMATURE')
for o in list(new):
 if o.type=='MESH':bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.update()
bones=[b for b in rig.data.bones if any(t in b.name.lower() for t in ['palmr','palm.r','thumb','fseg-r-','middlehandr','fingersr'])]
bones=[b for b in bones if not b.name.lower().endswith(('l','.l','_l'))]
assert bones,[b.name for b in rig.data.bones]
inv=rig.matrix_world.inverted()
groups={b.name:skin.vertex_groups.new(name=b.name) for b in bones}
for v in skin.data.vertices:
 p=inv@skin.matrix_world@v.co
 # Assign a digit by lateral position, then blend only along its chain.
 # Convert Blender world coordinates back to palm-local glTF coordinates.
 q=Matrix.Rotation(-math.pi/2,4,'X')@skin.matrix_world@v.co
 x,y,z=q
 centers=[-.069,-.024,.023,.067]
 f=min(range(4),key=lambda k:abs(x-centers[k]*(1+.16*max(0,min(1,(y-.205)/.27)))))
 chain=[b for b in bones if b.name.startswith('fseg-r-'+str(f)+'-')]
 chain.sort(key=lambda b:b.name)
 palm=next(b for b in bones if b.name=='PalmR')
 if x<-.085 and z<-.018 and y<.24:
  chain=[b for b in bones if 'thumb' in b.name.lower()]
 if y<.215 and not (x<-.085 and z<-.018):
  pair=[(palm,1)]
 else:
  candidates=[palm]+chain
  ds=[]
  for b in candidates:
   a=b.head_local;c=b.tail_local;d=c-a
   t=max(0,min(1,(p-a).dot(d)/max(d.length_squared,1e-12)))
   ds.append(((p-(a+t*d)).length,b))
  ds.sort(key=lambda e:e[0]); near=ds[:2]
  w=[1/max(d,.008)**4 for d,b in near];total=sum(w)
  pair=[(b,w[k]/total) for k,(d,b) in enumerate(near)]
 for b,w in pair:groups[b.name].add([v.index],w,'REPLACE')
mod=skin.modifiers.new('Original rig','ARMATURE');mod.object=rig
bpy.ops.object.select_all(action='DESELECT');skin.select_set(True);rig.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=out+'/low-bound.glb',export_format='GLB',use_selection=True,export_skins=True,export_animations=False)
print('BIND',json.dumps({'bones':list(groups),'vertices':len(skin.data.vertices)}))
bpy.ops.wm.save_as_mainfile(filepath=out+'/bound.blend')
