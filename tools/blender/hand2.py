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
for x,length,r in [(-.069,.218,.025),(-.024,.244,.026),(.023,.227,.024),(.067,.18,.021)]:
 ell((x,.224,.004),(r*1.16,.052,r*1.3))
 for k,(a,b) in enumerate([(0,.42),(.42,.75),(.75,1)]):
  y=.24+length*(a+b)/2
  ell((x*(1+.09*(a+b)/2),y,-.012*((a+b)/2)**2),(r*(1-.20*a),length*(b-a)/2+r*.68,r*(.95-.16*a)))
# Thumb runs obliquely from thenar pad toward index.
ell((-.092,.137,-.024),(.033,.069,.032),.58)
ell((-.119,.182,-.040),(.026,.049,.025),.70)
ell((-.135,.207,-.050),(.022,.030,.022),.65)
bpy.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join()
skin=bpy.context.object;skin.name='Independent high skin'
skin.data.remesh_voxel_size=.002
bpy.ops.object.voxel_remesh()
sm=skin.modifiers.new('Organic union','SMOOTH');sm.factor=1.1;sm.iterations=12
bpy.ops.object.modifier_apply(modifier=sm.name)
for p in skin.data.polygons:p.use_smooth=True
mat=bpy.data.materials.new('Skin');mat.diffuse_color=(.69,.40,.26,1);mat.use_nodes=True;mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.69,.40,.26,1);skin.data.materials.append(mat)
# Orthographic diagnostic renders from each side.
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=8;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=2
scene.render.resolution_x=600;scene.render.resolution_y=700;scene.render.resolution_percentage=100
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=.68
for loc,power in [((-.5,.4,-.7),35),((.5,.2,.7),45)]:
 bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=.8;o.rotation_euler=(Vector((0,.15,0))-o.location).to_track_quat('-Z','Y').to_euler()
for label,z in [('palm',-1),('back',1)]:
 cam.location=(0,.14,z);cam.rotation_euler=(0,math.pi if z<0 else 0,0)
 scene.render.filepath=out+'/'+label+'.png';bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=out+'/high.blend')
