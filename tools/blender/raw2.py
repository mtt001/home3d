import bpy,sys,json
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=src)
o=bpy.data.objects['Independent high skin']
m=o.data;m.calc_loop_triangles()
json.dump({'vertices':[list(o.matrix_world@v.co) for v in m.vertices],
 'faces':[list(t.vertices) for t in m.loop_triangles]},open(out,'w'),separators=(',',':'))
