"""Reauthor the tail in the v4 GLBs. Run from repo root on clean v4 inputs.
Coordinates are the sculpt's local centimetres. Existing non-tail data is retained.
"""
import json, math, random, struct, sys
from pathlib import Path

def rewrite(src, dst):
    raw = src.read_bytes()
    size = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    start = 28+size
    length = struct.unpack_from('<I', raw, 20+size)[0]
    buf = bytearray(raw[start:start+length])
    def accessor(values, fmt, kind, component, bounds=False):
        while len(buf)%4: buf.append(0)
        offset = len(buf)
        flat = [v for row in values for v in row]
        buf.extend(struct.pack('<'+fmt*len(flat), *flat))
        view = len(doc['bufferViews'])
        doc['bufferViews'].append(dict(buffer=0, byteOffset=offset, byteLength=len(buf)-offset))
        acc = dict(bufferView=view, componentType=component, count=len(values), type=kind)
        if bounds:
            acc.update(min=[min(r[k] for r in values) for k in range(3)],
                       max=[max(r[k] for r in values) for k in range(3)])
        doc['accessors'].append(acc)
        return len(doc['accessors'])-1
    def add(a,b): return tuple(x+y for x,y in zip(a,b))
    def mul(a,k): return tuple(x*k for x in a)
    def sub(a,b): return add(a,mul(b,-1))
    def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
    def norm(a):
        d=math.sqrt(sum(x*x for x in a)) or 1
        return mul(a,1/d)
    pos=[]; normals=[]; colors=[]; uv=[]; faces=[]
    def vertex(p,n,c,t):
        pos.append(p); normals.append(n); colors.append(c); uv.append(t)
        return len(pos)-1
    centers=[(2,-4,0),(1,0,0),(-.8,3,.2),(-2,6,.7),
             (-1.5,9,1.4),(0,11,2.2),(2.5,12.5,3),(6.8,12.8,3.5)]
    radii=[2.4,2.1,1.8,1.8,1.8,1.5,.8,.04]
    white=(.92,.90,.84); tan=(.40,.23,.12)
    def tone(y, dark=1):
        t=max(0,min(1,(3.8-y)/4.5))
        return mul(add(mul(white,1-t),mul(tan,t)),dark)
    def frame(t):
        t=max(0,min(7,t)); j=min(6,int(t)); f=t-j
        center=add(mul(centers[j],1-f),mul(centers[j+1],f))
        tangent=norm(sub(centers[min(7,j+2)],centers[max(0,j-1)]))
        u=norm(cross(tangent,(0,0,1))); v=norm(cross(tangent,u))
        return center,radii[j]*(1-f)+radii[j+1]*f,u,v
    def surface(t,a,scale=1):
        c,r,u,v=frame(t)
        n=add(mul(u,math.cos(a)),mul(v,math.sin(a)))
        return add(c,mul(n,r*scale)),n
    sides=16
    for j in range(len(centers)):
        for k in range(sides):
            q,n=surface(j,2*math.pi*k/sides)
            vertex(q,n,tone(q[1]),(.92,.35))
    for j in range(len(centers)-1):
        for k in range(sides):
            a=j*sides+k; b=j*sides+(k+1)%sides
            faces.extend([(a,a+sides,b),(b,a+sides,b+sides)])
    rng=random.Random(413 if 'sara' in src.name else 219)
    # Each lock follows the curved core, then lifts away and converges at its tip.
    for i in range(88):
        t=.35+(i+.35)/88*6.35
        a=i*2.399963+rng.uniform(-.22,.22)
        advance=rng.uniform(1.05,1.85)*(1-.28*max(0,t-4)/3)
        end=min(7,t+advance)
        width=rng.uniform(1.05,1.70)
        root,n=surface(t,a,.97)
        _,_,u,v=frame(t)
        side=norm(add(mul(u,-math.sin(a)),mul(v,math.cos(a))))
        mid,nm=surface((t+end)/2,a,1)
        tip,nt=surface(end,a,1)
        strength=math.sin(math.pi*min(.99,max(.01,t/7)))**.7
        mid=add(mid,mul(nm,1.15*strength))
        tip=add(tip,mul(nt,rng.uniform(2.2,3.0)*strength))
        trail=max(0,-n[0])*(1-t/7)
        tip=add(tip,(-5.2*trail,-.8*trail,0))
        base=len(pos)
        vertex(add(root,mul(side,-width)),n,tone(root[1],.76),(.012,.03))
        vertex(add(root,mul(side,width)),n,tone(root[1],.76),(.175,.03))
        vertex(add(mid,mul(side,-width*.55)),nm,tone(mid[1],.94),(.045,.49))
        vertex(add(mid,mul(side,width*.55)),nm,tone(mid[1],.94),(.145,.49))
        vertex(tip,nt,tone(tip[1]),(.093,.96))
        faces.extend([(base,base+1,base+3),(base,base+3,base+2),(base+2,base+3,base+4)])
    # Orient each face to the supplied outward normal, including the cards.
    for k,(a,b,c) in enumerate(faces):
        geometric=cross(sub(pos[b],pos[a]),sub(pos[c],pos[a]))
        outward=add(add(normals[a],normals[b]),normals[c])
        if sum(x*y for x,y in zip(geometric,outward))<0: faces[k]=(a,c,b)
    # Close the tiny end and buried root of the core.
    for k in range(1,sides-1):
        faces.extend([(0,k+1,k),((len(centers)-1)*sides,(len(centers)-1)*sides+k,(len(centers)-1)*sides+k+1)])
    attrs={k:accessor(v,'f',typ,5126,k=='POSITION') for k,v,typ in
           [('POSITION',pos,'VEC3'),('NORMAL',normals,'VEC3'),('COLOR_0',colors,'VEC3'),('TEXCOORD_0',uv,'VEC2')]}
    idx=accessor([(i,) for f in faces for i in f],'H','SCALAR',5123)
    node=next(n for n in doc['nodes'] if n.get('name')=='tail')
    prim=doc['meshes'][node['mesh']]['primitives'][0]
    prim['attributes']=attrs; prim['indices']=idx
    doc['buffers'][0]['byteLength']=len(buf)
    while len(buf)%4:buf.append(0)
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*((-len(js))%4)
    dst.write_bytes(struct.pack('<III',0x46546c67,2,28+len(js)+len(buf))+
      struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(buf),0x004e4942)+buf)
    print(dst, len(pos),len(faces),'tail vertices/triangles')

if __name__=='__main__':
    rewrite(Path(sys.argv[1]),Path(sys.argv[2]))
