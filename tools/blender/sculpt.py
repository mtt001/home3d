"""Offline right-hand sculpt. Run with Blender --background --factory-startup --python ... -- input.json output-prefix."""
import bpy, json, math, sys
from mathutils import Matrix, Vector
args=sys.argv[sys.argv.index('--')+1:]
src=json.load(open(args[0])); prefix=args[1]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
# Three/glTF Y up to Blender Z up.
C=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
def sculpt(v):
 x,y,z=v['xyz']; name=v['p']
 # Preserve the wrist boundary and smoothly sculpt the palmar pads and dorsal arch.
 w=smooth(.035,.12,y)*(1-smooth(.22,.28,y))
 if 'smooth-hand' in name or 'hand-fingers' in name:
  # Right palm has its radial edge at negative X.
  thenar=math.exp(-((x+.052)/.038)**2-((y-.135)/.075)**2)
  hypothenar=math.exp(-((x-.067)/.034)**2-((y-.145)/.085)**2)
  hollow=math.exp(-(x/.042)**2-((y-.16)/.06)**2)
  z+=w*((-.010*thenar-.007*hypothenar+.007*hollow)*smooth(0,.022,-z)
        +.003*math.cos(x*48)*smooth(0,.022,z))
  x*=1+.035*w
 # A shared field shapes the knuckles, webs and phalanges without separating
 # stitched rings. The source supplies a loop at every joint and blended weights.
 centers=[-.069,-.024,.023,.067]
 weights=[math.exp(-((x-c)/.018)**2) for c in centers]
 total=sum(weights) or 1
 center=sum(c*q for c,q in zip(centers,weights))/total
 digit=smooth(.25,.31,y)
 x=center+(x-center)*(1-.11*digit)
 z+=digit*.0018*math.cos((y-.255)*95)*smooth(0,.018,z)
 # A shared continuous field keeps nail and skin surfaces registered.
 finger=smooth(.255,.34,y)
 z-=.004*finger*max(0,y-.255)/.24
 return Vector((x,y,z))
coords=[Vector(v['xyz']) if len(args)>2 and args[2]=='rest' else sculpt(v) for v in src['vertices']]
mesh=bpy.data.meshes.new('Right hand'); mesh.from_pydata([C@p for p in coords],[],src['faces']); mesh.update()
obj=bpy.data.objects.new('Right hand',mesh); bpy.context.collection.objects.link(obj)
for p in mesh.polygons:p.use_smooth=True
mat=bpy.data.materials.new('Skin'); mat.diffuse_color=(.694,.402,.258,1); mat.roughness=.9; obj.data.materials.append(mat)
nail=bpy.data.materials.new('Nail'); nail.diffuse_color=(.784,.479,.361,1); nail.roughness=.61; obj.data.materials.append(nail)
for poly in mesh.polygons:
 if all('nail-' in src['vertices'][i]['p'] for i in poly.vertices):poly.material_index=1
# Export the sculpt and the unchanged bind-space skeleton.
def matcol(a):return Matrix([a[i::4] for i in range(4)])
to_palm=matcol(src['toPalm'])
arm=bpy.data.armatures.new('Original bind rig'); rig=bpy.data.objects.new('Original bind rig',arm); bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for b in src['bones']:
 eb=arm.edit_bones.new(b['name'])
 M=C@to_palm@matcol(b['inv']).inverted()@C.inverted()
 eb.matrix=M; eb.length=.03
for i,b in enumerate(src['bones']):
 if b['parent']>=0: arm.edit_bones[b['name']].parent=arm.edit_bones[src['bones'][b['parent']]['name']]
bpy.ops.object.mode_set(mode='OBJECT')
for b in src['bones']:obj.vertex_groups.new(name=b['name'])
for i,v in enumerate(src['vertices']):
 for j,w in zip(v['j'],v['w']):
  if w>0:obj.vertex_groups[j].add([i],w,'REPLACE')
mod=obj.modifiers.new('Original bind','ARMATURE'); mod.object=rig; obj.parent=rig
bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=prefix+'.glb',export_format='GLB',export_skins=True,export_animations=False)
# Transport the original smooth normals through the sculpt's local Jacobian.
out=[]
for i,v in enumerate(src['vertices']):
 p=Vector(v['xyz']); eps=1e-5
 cols=[]
 for axis in range(3):
  a=p.copy(); b=p.copy(); a[axis]+=eps; b[axis]-=eps
  cols.append((sculpt(dict(v,xyz=a))-sculpt(dict(v,xyz=b)))/(2*eps))
 J=Matrix(cols).transposed()
 n=(J.inverted().transposed()@Vector(v['normal'])).normalized()
 out.append({'i':v['i'],'xyz':list(coords[i]),'normal':list(n)})
json.dump(out,open(prefix+'.json','w'),separators=(',',':'))
