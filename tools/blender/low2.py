"""Generate a low-poly diagnostic from the independent high skin."""
import bpy,sys,bmesh,json
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=src)
skin=bpy.data.objects['Independent high skin']
bpy.ops.object.select_all(action='DESELECT');skin.select_set(True);bpy.context.view_layer.objects.active=skin
tri=skin.modifiers.new('Triangulate','TRIANGULATE');bpy.ops.object.modifier_apply(modifier=tri.name)
dec=skin.modifiers.new('Low surface','DECIMATE');dec.ratio=2800/len(skin.data.polygons)
bpy.ops.object.modifier_apply(modifier=dec.name)
for p in skin.data.polygons:p.use_smooth=True
bm=bmesh.new();bm.from_mesh(skin.data)
print('LOW',json.dumps({'triangles':len(bm.faces),'nonmanifold':sum(not e.is_manifold for e in bm.edges),'euler':len(bm.verts)-len(bm.edges)+len(bm.faces)}))
bm.free()
bpy.ops.wm.save_as_mainfile(filepath=out)
