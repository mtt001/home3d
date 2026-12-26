"""Bind independent low skin to the rest GLB armature only."""
import bpy,sys,math,json
from mathutils import Vector
low,rest,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=low)
skin=bpy.data.objects['Independent high skin']
bpy.ops.object.select_all(action='DESELECT');skin.select_set(True);bpy.context.view_layer.objects.active=skin
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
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
 distances=[]
 for b in bones:
  a=b.head_local;c=b.tail_local;d=c-a
  t=max(0,min(1,(p-a).dot(d)/max(d.length_squared,1e-12)))
  distances.append(((p-(a+t*d)).length,b.name))
 near=sorted(distances)[:2]
 w=[1/max(d,.004)**4 for d,n in near];total=sum(w)
 for (_,n),q in zip(near,w):groups[n].add([v.index],q/total,'REPLACE')
skin.parent=rig;skin.matrix_parent_inverse=rig.matrix_world.inverted()
mod=skin.modifiers.new('Original rig','ARMATURE');mod.object=rig
bpy.ops.object.select_all(action='DESELECT');skin.select_set(True);rig.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=out+'/low-bound.glb',export_format='GLB',use_selection=True,export_skins=True,export_animations=False)
print('BIND',json.dumps({'bones':list(groups),'vertices':len(skin.data.vertices)}))
bpy.ops.wm.save_as_mainfile(filepath=out+'/bound.blend')
