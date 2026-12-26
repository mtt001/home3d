import json,struct,sys
from pathlib import Path
def read(p):
 b=Path(p).read_bytes();n=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+n]);return j,b[28+n:]
a,ab=read(sys.argv[1]);b,bb=read(sys.argv[2])
def joints(j):return [j['nodes'][i] for i in j['skins'][0]['joints']]
assert joints(a)==joints(b),'joint order or matrices changed'
assert a['skins'][0]['joints']==b['skins'][0]['joints']
def accessor(j,buf,i):
 x=j['accessors'][i];v=j['bufferViews'][x['bufferView']];o=v.get('byteOffset',0)+x.get('byteOffset',0)
 fmt={5121:'B',5123:'H',5125:'I',5126:'f'}[x['componentType']]
 k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[x['type']]
 stride=v.get('byteStride',struct.calcsize(fmt)*k)
 return [struct.unpack_from('<'+fmt*k,buf,o+n*stride) for n in range(x['count'])]
assert accessor(a,ab,a['skins'][0]['inverseBindMatrices'])==accessor(b,bb,b['skins'][0]['inverseBindMatrices'])
pa=a['meshes'][0]['primitives'];pb=b['meshes'][0]['primitives']
assert len(pa)==len(pb)
for x,y in zip(pa,pb):
 for k in ['JOINTS_0','WEIGHTS_0']:
  u=accessor(a,ab,x['attributes'][k]);v=accessor(b,bb,y['attributes'][k])
  assert u==v,k
  if k=='WEIGHTS_0':assert all(abs(sum(w)-1)<1e-5 for w in u)
print(json.dumps({'jointCount':len(joints(a)),'jointOrderAxesBind':'identical','inverseBind':'identical','skinWeights':'identical','restBytes':Path(sys.argv[1]).stat().st_size,'sculptBytes':Path(sys.argv[2]).stat().st_size}))
