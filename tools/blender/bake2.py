"""UV and selected-to-active 512px normal/AO bake for independent hand."""
import bpy,sys,json,math
from mathutils import Vector
low,high,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=low)
lo=bpy.data.objects['Independent high skin']
with bpy.data.libraries.load(high,link=False) as (src,dst):
 dst.objects=[n for n in src.objects if n=='Independent high skin' or n.startswith('Nail plate')]
hi=[o for o in dst.objects if o]
for o in hi:
 bpy.context.collection.objects.link(o)
 if o.name.startswith('Independent high skin'):
  inv=o.matrix_world.inverted()
  for v in o.data.vertices:
   p=o.matrix_world@v.co;x,y,z=p
   if z<-.015:
    fade=min(1,max(0,(-z-.015)/.018))
    fold=sum(math.exp(-((y-(c+.20*x+1.2*x*x))/.0025)**2) for c in [.105,.166,.205])
    p.z+=.00065*fade*fold
   if z>.012:
    ridge=sum(math.exp(-((x-c*(.4+2*y))/.009)**2) for c in [-.065,-.023,.023,.065])
    p.z+=.0012*ridge*math.exp(-((y-.15)/.085)**2)
   v.co=inv@p
  o.data.update()
bpy.ops.object.select_all(action='DESELECT');lo.select_set(True);bpy.context.view_layer.objects.active=lo
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(island_margin=.025)
bpy.ops.object.mode_set(mode='OBJECT')
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=32
scene.render.threads_mode='FIXED';scene.render.threads=2
mat=bpy.data.materials.new('Baked skin');mat.use_nodes=True;lo.data.materials.clear();lo.data.materials.append(mat)
node=mat.node_tree.nodes.new('ShaderNodeTexImage')
scene.render.bake.use_selected_to_active=True
scene.render.bake.cage_extrusion=.008;scene.render.bake.max_ray_distance=.016
bpy.ops.object.select_all(action='DESELECT')
for o in hi:o.select_set(True)
lo.select_set(True);bpy.context.view_layer.objects.active=lo
for name,typ in [('normal','NORMAL'),('ao','AO')]:
 img=bpy.data.images.new(name,512,512,alpha=False);img.colorspace_settings.name='Non-Color'
 node.image=img;mat.node_tree.nodes.active=node
 bpy.ops.object.bake(type=typ)
 if name=='ao':
  import numpy as np
  pixels=np.empty(len(img.pixels),dtype=np.float32);img.pixels.foreach_get(pixels)
  pixels=pixels.reshape(-1,4);pixels[:,:3]=.78+.22*pixels[:,:3];img.pixels.foreach_set(pixels.ravel());img.update()
 img.filepath_raw=out+'/'+name+'.png';img.file_format='PNG';img.save()
lo.data.calc_loop_triangles();lo.data.calc_tangents()
uv=lo.data.uv_layers.active.data
json.dump([{'v':l.vertex_index,'uv':list(uv[l.index].uv),'n':list(l.normal),'t':list(l.tangent),'sign':l.bitangent_sign} for l in lo.data.loops],open(out+'/loops.json','w'))
# Persist the UV mesh and render the mapped surface for inspection.
for o in hi:o.hide_render=True
scene.render.bake.use_selected_to_active=False
bs=mat.node_tree.nodes.get('Principled BSDF')
normal=mat.node_tree.nodes.new('ShaderNodeTexImage');normal.image=bpy.data.images.load(out+'/normal.png')
nm=mat.node_tree.nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.65
mat.node_tree.links.new(normal.outputs['Color'],nm.inputs['Color'])
mat.node_tree.links.new(nm.outputs['Normal'],bs.inputs['Normal'])
ao=mat.node_tree.nodes.new('ShaderNodeTexImage');ao.image=bpy.data.images.load(out+'/ao.png')
mix=mat.node_tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
mix.inputs[1].default_value=(.69,.40,.26,1)
mat.node_tree.links.new(ao.outputs['Color'],mix.inputs[2]);mat.node_tree.links.new(mix.outputs[0],bs.inputs['Base Color'])
bpy.ops.wm.save_as_mainfile(filepath=out+'/mapped.blend')
for label,z in [('mapped-palm',-1),('mapped-back',1)]:
 cam=scene.camera;cam.location=(0,.14,z);cam.rotation_euler=(0,math.pi if z<0 else 0,0)
 scene.render.filepath=out+'/'+label+'.png';bpy.ops.render.render(write_still=True)
