"""Restore original joint order and bind matrices after Blender's glTF export."""
import json,struct,sys
from pathlib import Path
path=Path(sys.argv[1]); src=json.load(open(sys.argv[2])); raw=path.read_bytes()
size,typ=struct.unpack_from('<II',raw,12); doc=json.loads(raw[20:20+size])
off=20+size; size,typ=struct.unpack_from('<II',raw,off); buf=bytearray(raw[off+8:off+8+size])
skin=doc['skins'][0]; old=[doc['nodes'][i]['name'] for i in skin['joints']]
names=[b['name'] for b in src['bones']]
assert set(old)==set(names)
remap=[names.index(n) for n in old]
def read_accessor(idx):
 a=doc['accessors'][idx]; v=doc['bufferViews'][a['bufferView']]
 return a,v.get('byteOffset',0)+a.get('byteOffset',0),v.get('byteStride')
for mesh in doc['meshes']:
 for p in mesh['primitives']:
  idx=p['attributes']['JOINTS_0']; a,off,stride=read_accessor(idx)
  fmt={5121:'B',5123:'H'}[a['componentType']]; step=struct.calcsize(fmt)
  for i in range(a['count']):
   at=off+i*(stride or 4*step)
   for k in range(4):
    x=struct.unpack_from('<'+fmt,buf,at+k*step)[0]
    struct.pack_into('<'+fmt,buf,at+k*step,remap[x])
def mul(a,b):
 return [sum(a[k*4+r]*b[c*4+k] for k in range(4)) for c in range(4) for r in range(4)]
def inv(a):
 m=[[a[c*4+r] for c in range(4)]+[float(r==c) for c in range(4)] for r in range(4)]
 for i in range(4):
  k=max(range(i,4),key=lambda k:abs(m[k][i]));m[i],m[k]=m[k],m[i]
  n=m[i][i];assert abs(n)>1e-12;m[i]=[v/n for v in m[i]]
  for k in range(4):
   if k!=i:
    n=m[k][i];m[k]=[a-n*b for a,b in zip(m[k],m[i])]
 return [m[r][c+4] for c in range(4) for r in range(4)]
# Bone matrices in palm space, in the original order.
bind=[mul(src['toPalm'],inv(b['inv'])) for b in src['bones']]
ibm=[x for m in bind for x in inv(m)]
while len(buf)%4:buf.append(0)
offset=len(buf);buf.extend(struct.pack('<'+'f'*len(ibm),*ibm))
views=doc['bufferViews'];views.append({'buffer':0,'byteOffset':offset,'byteLength':len(ibm)*4})
doc['accessors'].append({'bufferView':len(views)-1,'componentType':5126,'count':len(bind),'type':'MAT4'})
ibmidx=len(doc['accessors'])-1
nodes=[{'name':'Right hand','mesh':0,'skin':0}]
for i,b in enumerate(src['bones']):
 parent=b['parent']; local=mul(inv(bind[parent]),bind[i]) if parent>=0 else bind[i]
 node={'name':b['name'],'matrix':local}
 children=[j+1 for j,c in enumerate(src['bones']) if c['parent']==i]
 if children:node['children']=children
 nodes.append(node)
doc['nodes']=nodes;doc['skins']=[{'joints':list(range(1,len(nodes))),'inverseBindMatrices':ibmidx}]
doc['scenes']=[{'nodes':[0]+[i+1 for i,b in enumerate(src['bones']) if b['parent']<0]}];doc['scene']=0
doc['buffers'][0]['byteLength']=len(buf)
j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4);buf+=b'\0'*((-len(buf))%4)
path.write_bytes(struct.pack('<III',0x46546c67,2,12+8+len(j)+8+len(buf))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(buf),0x004e4942)+buf)
