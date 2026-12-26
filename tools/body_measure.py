"""Approximate centimetre sections of the standing runtime mesh, in world space."""
import json,sys,numpy as np
d=json.load(open(sys.argv[1]));v=np.array(d['frames'][0]['positions']).reshape(-1,3)
out={}
for p in d['parts']:
 name=p['name']
 if not any(k in name for k in ['shirt-torso','continuous-sleeve','continuous-trouser','outfit-neck','round-trouser-pelvis']):continue
 a=v[p['vertexStart']:p['vertexStart']+p['vertexCount']]
 sections=[]
 for y in range(10,161,5):
  b=a[np.abs(a[:,1]-y)<=2.5]
  if len(b)>3:
   sections.append({'height_cm':y,'width_cm':round(float(np.ptp(b[:,0])),1),'depth_cm':round(float(np.ptp(b[:,2])),1)})
 out[name]=sections
print(json.dumps(out,indent=2))
