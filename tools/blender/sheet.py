"""Smooth shaded production joint samples, with mirrored cameras and contact guides."""
import json,sys,math
import numpy as np
from PIL import Image,ImageDraw,ImageFont
d=json.load(open(sys.argv[1]))
font=lambda n:ImageFont.truetype('/Library/Fonts/Arial Unicode.ttf',n)
W,H=850,420
im=Image.new('RGB',(2*W,math.ceil(len(d['poses'])/2)*H+65),'#e9edf2'); dr=ImageDraw.Draw(im)
dr.text((18,10),'左右手採相同鏡像姿勢｜握杯為比較用姿勢，非遊戲實拍',font=font(30),fill='#182b40')
def unit(v):return v/max(1e-12,np.linalg.norm(v))
light=unit(np.array([-.4,.8,-1.]))
angles=[(.55,-.3,-1),(.7,.1,-1),(.7,.3,1),(.8,.15,-1),(.9,.15,-1),(.8,-.2,-1),(.9,-.3,1),(.8,-.5,-1)]
for n,label in enumerate(d['poses']):
 x=n%2*W;y=65+n//2*H
 dr.rounded_rectangle((x+5,y+5,x+W-5,y+H-5),12,fill='white')
 dr.text((x+16,y+9),label,font=font(25),fill='#182b40')
 cam=unit(np.array(angles[n % len(angles)],float));right=unit(np.cross([0,1,0],cam));up=unit(np.cross(cam,right))
 bounds=[]
 for h,hand in enumerate(d['hands']):
  v=np.array(hand['frames'][n]);v[:,0]*=(-1 if h==0 else 1)
  used=np.unique(np.array(hand['faces']))
  bounds.append(np.stack([v[used]@right,v[used]@up],axis=1))
 union=np.concatenate(bounds)
 common_scale=min(325/max(.01,np.ptp(union[:,0])),310/max(.01,np.ptp(union[:,1])))
 for h,hand in enumerate(d['hands']):
  xx=x+h*W//2
  dr.text((xx+16,y+43),['左手 three.js','右手 Blender'][h],font=font(19),fill='#45617b')
  v=np.array(hand['frames'][n]);v[:,0]*=(-1 if h==0 else 1)
  faces=np.array(hand['faces']);tri=v[faces]
  normals=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
  vn=np.zeros_like(v)
  for k in range(3):np.add.at(vn,faces[:,k],normals)
  vn/=np.maximum(np.linalg.norm(vn,axis=1)[:,None],1e-12)
  shade=np.clip(.48+.52*np.abs(vn@light),0,1)
  proj=np.stack([v@right,v@up,v@cam],axis=1)
  used=np.unique(faces); visible=proj[used]
  mid=(visible[:,:2].min(axis=0)+visible[:,:2].max(axis=0))/2
  scale=min(325/max(.01,np.ptp(visible[:,0])),310/max(.01,np.ptp(visible[:,1])))
  xy=np.stack([xx+W/4+(proj[:,0]-mid[0])*scale,y+235-(proj[:,1]-mid[1])*scale],axis=1)
  scale=common_scale
  xy=np.stack([xx+W/4+(proj[:,0]-mid[0])*scale,y+235-(proj[:,1]-mid[1])*scale],axis=1)
  zbuf=np.full((H,W//2),-np.inf)
  guide=Image.new('RGB',(W//2,H),'white'); gd=ImageDraw.Draw(guide,'RGBA')
  if n==4:
   gd.rounded_rectangle((120,135,285,322),18,fill=(120,150,170,55),outline=(100,130,150,110),width=3)
   gd.ellipse((120,120,285,157),fill=(140,165,180,55),outline=(100,130,150,110),width=3)
  if n==5:gd.ellipse((115,130,295,310),fill=(130,155,170,55),outline=(100,130,150,110),width=3)
  rgb=np.array(guide)
  xy[:,0]-=xx;xy[:,1]-=y
  for j,f in enumerate(faces):
   t=xy[f];lo=np.maximum(np.floor(t.min(axis=0)).astype(int),[0,0]);hi=np.minimum(np.ceil(t.max(axis=0)).astype(int),[W//2-1,H-1])
   if np.any(hi<lo):continue
   A,B,C=t;u=B-A;v=C-A;det=u[0]*v[1]-u[1]*v[0]
   if abs(det)<1e-8:continue
   X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1)+.5-A[0],np.arange(lo[1],hi[1]+1)+.5-A[1])
   b=(X*v[1]-Y*v[0])/det;c=(u[0]*Y-u[1]*X)/det;aa=1-b-c
   depth=aa*proj[f[0],2]+b*proj[f[1],2]+c*proj[f[2],2]
   sl=np.s_[lo[1]:hi[1]+1,lo[0]:hi[0]+1]
   mask=(aa>=0)&(b>=0)&(c>=0)&(depth>zbuf[sl])
   lum=aa*shade[f[0]]+b*shade[f[1]]+c*shade[f[2]]
   base=np.array([[217,170,139],[194,181,157],[229,184,162]][hand['kind'][j]])
   rgb[sl][mask]=np.clip(lum[mask,None]*base,0,255).astype('uint8')
   zbuf[sl][mask]=depth[mask]
  # Preserve the headings above the rendered region.
  im.paste(Image.fromarray(rgb[65:]),(xx,y+65))

im.save(sys.argv[2])
