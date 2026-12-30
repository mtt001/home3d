"""Bake the subdivided simulated shirt and trousers. Only tangent slopes leave
this tool. No portrait, fitting data or motion track is part of the atlas."""
import sys,json
from pathlib import Path
import numpy as np
from PIL import Image
src=json.loads(Path(sys.argv[1]).read_text())
atlas=np.zeros((512,512),float)

def panel(m,first,cols,rows,x,y,width,height,reverse=False):
    # Each cage quad contributes four edge midpoints and a face centre.
    # Project displacement relative to the bilinear patch along its normal.
    p=np.array(m['pos'])
    t=np.array(m['tri']).reshape(-1,8,3)[first:first+cols*rows]
    cage=t[:,[0,2,4,7],[2,1,0,0]]
    if reverse:cage=cage[:,::-1]
    a,b,c,d=p[cage].transpose(1,0,2)
    n=np.cross(c-a,d-b)
    n/=np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-8)
    delta=p[t[:,0,0]]-(a+b+c+d)/4
    depth=(n*delta).sum(axis=1).reshape(rows,cols)
    # Creases in the eased cage survive even on near-planar subquads.
    centre=(a+b+c+d).reshape(rows,cols,3)/4
    lap=centre-(np.roll(centre,-1,1)+np.roll(centre,1,1))/2
    relief=(lap*n.reshape(rows,cols,3)).sum(axis=2)
    wave=depth+relief*.32
    wave-=wave.mean(axis=1,keepdims=True)
    field=Image.fromarray(wave.astype('f')).resize((width,height),Image.Resampling.BICUBIC)
    atlas[y:y+height,x:x+width]=np.clip(np.asarray(field)*20,-.9,.9)
pants=src['frozen'][0]
panel(pants,128,24,13,0,0,256,320)
panel(pants,440,24,13,256,0,256,320,True)
panel(pants,0,32,4,0,320,512,64)
panel(src['shirt'],0,32,10,0,384,512,128)
y,x=np.indices(atlas.shape)
atlas+=.003*np.cos(x*1.6)*np.sin(y*2.35)
dy,dx=np.gradient(atlas)
# Signed four-bit components. Decode once into a regular linear normal map.
def pack(v):return np.clip(np.round(-v*94),-7,7).astype(int)+8
Path(sys.argv[2]).write_bytes((pack(dx)+16*pack(dy)).astype('u1').tobytes())
