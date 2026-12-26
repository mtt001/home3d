"""Render matched runtime mesh samples with a fixed orthographic camera."""
import json,sys,math
import numpy as np
from PIL import Image,ImageDraw,ImageFont
before=json.load(open(sys.argv[1]))
after=json.load(open(sys.argv[2])) if sys.argv[2]!='-' else None
W,H=260,345
font=ImageFont.truetype('/Library/Fonts/Arial Unicode.ttf',16)
im=Image.new('RGB',(W*4*(2 if after else 1),H*5+42),'#e6ebef');d=ImageDraw.Draw(im)
d.text((12,8),'HOME3D body · runtime mesh · '+('before / after in paired panels' if after else 'baseline'),font=font,fill='#203444')
cams=[[0,0,-1],[1,0,0],[0,0,1],[.72,0,-.72]]
def unit(x):return x/max(1e-12,np.linalg.norm(x))
def project(v,cam):
 c=unit(np.array(cam,float));r=unit(np.cross([0,1,0],c));u=np.cross(c,r)
 return np.stack([v@r,v@u,v@c],axis=1)
def draw(data,ref,fi,cam):
 v=np.array(data['frames'][fi]['positions']).reshape(-1,3)
 rv=np.array(ref['frames'][fi]['positions']).reshape(-1,3)
 q=project(v,cam);rq=project(rv,cam)
 lo=rq[:,:2].min(0);hi=rq[:,:2].max(0);mid=(lo+hi)/2
 scale=min((W-18)/max(1,hi[0]-lo[0]),(H-40)/max(1,hi[1]-lo[1]))
 xy=np.stack([W/2+(q[:,0]-mid[0])*scale, (H+20)/2-(q[:,1]-mid[1])*scale],axis=1)
 faces=np.array(data['faces']).reshape(-1,3);tri=v[faces]
 normals=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
 vn=np.zeros_like(v)
 for k in range(3):np.add.at(vn,faces[:,k],normals)
 vn/=np.maximum(1e-12,np.linalg.norm(vn,axis=1))[:,None]
 light=unit(np.array([-.4,.8,.65]));shade=.46+.54*np.abs(vn@light)
 col=np.array(data['colors']).reshape(-1,3)
 # Runtime vertex colors are linear.
 rgb=np.clip(np.power(np.maximum(0,col),1/2.2)*255*shade[:,None],0,255)
 fc=rgb[faces].mean(1).astype(int)
 order=np.argsort(q[faces,2].mean(1))
 tile=Image.new('RGB',(W,H),'#f7f8fa');p=ImageDraw.Draw(tile)
 for j in order:
  f=faces[j];p.polygon([tuple(x) for x in xy[f]],fill=tuple(fc[j]))
 return tile
for fi,frame in enumerate(before['frames']):
 for ci,cam in enumerate(cams):
  x=ci*W*(2 if after else 1);y=42+fi*H
  tile=draw(before,before,fi,cam)
  if after:
   # Preserve the projection's pixel aspect and scale in both tiles.
   other=draw(after,before,fi,cam)
   tile=Image.fromarray(np.concatenate([np.array(tile),np.array(other)],axis=1))
  im.paste(tile,(x,y));label=frame['label']+' · '+['front','side','back','3/4'][ci]
  d.text((x+5,y+3),label+(' · before' if after else ''),font=font,fill='#203444')
  if after:d.text((x+W+5,y+3),label+' · after',font=font,fill='#203444')
im.save(sys.argv[3])
