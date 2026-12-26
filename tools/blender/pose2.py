import bpy,sys,math
from mathutils import Quaternion,Vector,Matrix
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=src)
scene=bpy.context.scene;scene.render.threads_mode='FIXED';scene.render.threads=2
C=Matrix.Rotation(math.pi/2,4,'X')
for o in scene.objects:
 if o.type in {'CAMERA','LIGHT'}:o.matrix_world=C@o.matrix_world
rig=next(o for o in scene.objects if o.type=='ARMATURE')
for pose in ['rest','fist']:
 if pose=='fist':
  for b in rig.pose.bones:
   if b.name.startswith('fseg-r-'):
    axis=b.bone.matrix_local.to_quaternion().inverted()@Vector((1,0,0))
    b.rotation_mode='QUATERNION';b.rotation_quaternion=Quaternion(axis,-.8)
 bpy.context.view_layer.update()
 scene.render.filepath=out+'/'+pose+'.png'
 bpy.ops.render.render(write_still=True)
