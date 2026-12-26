"""Smooth shaded production joint samples, with mirrored cameras and contact guides."""
import json,sys,math
import numpy as np
from PIL import Image,ImageDraw,ImageFont
d=json.load(open(sys.argv[1]))
font=lambda n:ImageFont.truetype('/Library/Fonts/Arial Unicode.ttf',n)
W,H=850,420
im=Image.new('RGB',(2*W,4*H+65),'#e9edf2'); dr=ImageDraw.Draw(im)
dr.text((18,10),'HOME3D · 手部比較｜相同姿勢與光線',font=font(30),fill='#182b40')
def unit(v):return v/max(1e-12,np.linalg.norm(v))
light=unit(np.array([-.4,.8,-1.]))
angles=[(.55,-.3,-1),(.7,.1,-1),(.7,.3,1),(.8,.15,-1),(.9,.15,-1),(.8,-.2,-1),(.9,-.3,1),(.8,-.5,-1)]
for n,label in enumerate(d['poses']):
 x=n%2*W;y=65+n//2*H
 dr.rounded_rectangle((x+5,y+5,x+W-5,y+H-5),12,fill='white')
 dr.text((x+16,y+9),label,font=font(25),fill='#182b40')
 cam=unit(np.array(angles[n],float));right=unit(np.cross([0,1,0],cam));up=unit(np.cross(cam,right))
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
  for j in np.argsort(proj[faces,2].mean(axis=1)):
   f=faces[j];kind=hand['kind'][j]
   base=np.array([[217,170,139],[194,181,157],[229,184,162]][kind])
   col=tuple((base*shade[f].mean()).astype(int))
   dr.polygon([tuple(p) for p in xy[f]],fill=col)
im.save(sys.argv[2])
