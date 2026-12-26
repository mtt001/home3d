"""Offline shirt relief sculpt, decimation and normal bake. No external assets."""
import bpy,sys,json,math
from mathutils import Vector
src,out=sys.argv[sys.argv.index('--')+1:]
d=json.load(open(src))
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
mesh=bpy.data.meshes.new('Runtime shirt');mesh.from_pydata(d['positions'],[],d['faces']);mesh.update()
obj=bpy.data.objects.new('Shirt sculpt',mesh);bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj;obj.select_set(True)
sub=obj.modifiers.new('Sculpt resolution','SUBSURF');sub.subdivision_type='SIMPLE';sub.levels=3
bpy.ops.object.modifier_apply(modifier=sub.name)
for p in obj.data.polygons:p.use_smooth=True
obj.data.update()
# Broad cloth folds, shoulder blades and diagonal tension towards the hem.
for v in obj.data.vertices:
 x,y,z=v.co
 n=v.normal.copy()
 back=max(0,-n.z)
 front=max(0,n.z)
 waist=math.exp(-((y+.30)/.36)**2)
 blade=math.exp(-((abs(x)-.27)/.15)**2-((y-.43)/.25)**2)
 fold=math.sin(19*y+7*abs(x)+.8*math.sin(8*x))
 relief=.0045*waist*fold*(.35+.65*abs(n.z)) + .004*back*blade
 relief+=.0025*front*waist*math.sin(27*y-8*x)
 v.co+=n*relief
obj.data.update()
high=obj
# Keep a decimated version to check the triangle budget.
me=high.data;me.calc_loop_triangles()
tris=me.loop_triangles
low=high.copy();low.data=high.data.copy();bpy.context.collection.objects.link(low);low.name='Decimated shirt'
bpy.ops.object.select_all(action='DESELECT');low.select_set(True);bpy.context.view_layer.objects.active=low
dec=low.modifiers.new('Runtime triangle budget','DECIMATE')
dec.ratio=min(1,len(d['faces'])/len(tris));bpy.ops.object.modifier_apply(modifier=dec.name)
print('SCULPT_COUNTS',len(tris),len(low.data.polygons),len(d['faces']))
# Bake onto the exact runtime topology and its lathe UVs. The decimation
# above checks the available triangle budget without changing the seam.
low.hide_render=True
mesh=bpy.data.meshes.new('Runtime bake target');mesh.from_pydata(d['positions'],[],d['faces']);mesh.update()
target=bpy.data.objects.new('Runtime bake target',mesh);bpy.context.collection.objects.link(target)
for p in mesh.polygons:p.use_smooth=True
mesh.normals_split_custom_set_from_vertices(d['normals'])
uv=mesh.uv_layers.new(name='UVMap')
for loop in mesh.loops:uv.data[loop.index].uv=d['uv'][loop.vertex_index]
low=target
mat=bpy.data.materials.new('Normal bake');mat.use_nodes=True;low.data.materials.clear();low.data.materials.append(mat)
img=bpy.data.images.new('Shirt normal',128,128,alpha=False);img.colorspace_settings.name='Non-Color'
node=mat.node_tree.nodes.new('ShaderNodeTexImage');node.image=img;mat.node_tree.nodes.active=node
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=4;scene.render.threads_mode='FIXED';scene.render.threads=2
scene.render.bake.use_selected_to_active=True;scene.render.bake.cage_extrusion=.02;scene.render.bake.max_ray_distance=.04
bpy.ops.object.select_all(action='DESELECT');high.select_set(True);low.select_set(True);bpy.context.view_layer.objects.active=low
bpy.ops.object.bake(type='NORMAL')
img.filepath_raw=out+'/shirt-normal.png';img.file_format='PNG';img.save()
