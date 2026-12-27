import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
for (const speed of [110,150]) test(`level walking at ${speed} cm/s keeps the head level and folds the swing knee`, {skip}, async()=>{
  const {avatar,bone,feet,THREE:T}=await load(),v=()=>new T.Vector3();
  const p=n=>bone(n).getWorldPosition(v()),rows=[];
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const soles=feet.map((f,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]);
    const inv=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(f)];
    return Array.from({length:part.vertexCount},(_,j)=>v().fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(inv));
  });
  let lowest=Infinity,highest=-Infinity,slide=0;
  const planted=[null,null];
  avatar.hide();
  for(let i=0;i<340;i++){
    avatar.update({freeWalk:true,x:0,z:-i*speed/60,yaw:0,walking:true,walkDistance:i*speed/60,visible:true,dt:1/60});
    if(i<180)continue;
    const hip=p('upperlegl').lerp(p('upperlegr'),.5);
    const height=Math.min(...feet.map((f,j)=>{
      f.updateWorldMatrix(true,false);
      const points=soles[j].map(p=>v().copy(p).applyMatrix4(f.matrixWorld));
      const k=points.reduce((best,p,n)=>p.y<points[best].y?n:best,0),y=points[k].y;
      const rotation=f.getWorldQuaternion(new T.Quaternion()),last=planted[j];
      if(Math.abs(y)>1) planted[j]=null;
      else if(!last||rotation.angleTo(last.rotation)>.5*Math.PI/180)
        planted[j]={rotation,point:points[k],index:k};
      else {
        const p=points[last.index];
        if(Math.abs(p.y)<=1)slide=Math.max(slide,Math.hypot(p.x-last.point.x,p.z-last.point.z));
      }
      return y;
    }));
    lowest=Math.min(lowest,height); highest=Math.max(highest,height);
    rows.push({head:p('head').y,hip,foot:feet.map(f=>f.getWorldPosition(v())),
      knee:['l','r'].map(s=>180-p('upperleg'+s).sub(p('lowerleg'+s))
        .angleTo(p('foot'+s).sub(p('lowerleg'+s)))*180/Math.PI)});
  }
  const heads=rows.map(r=>r.head),bob=Math.max(...heads)-Math.min(...heads);
  const mid=[],land=[];
  for(let i=1;i<rows.length-1;i++)for(let j=0;j<2;j++){
    const a=rows[i-1],b=rows[i],c=rows[i+1];
    const rel=r=>r.hip.z-r.foot[j].z;
    if(rel(a)<0&&rel(b)>=0&&rel(c)>rel(b))mid.push(b.knee[j]);
    if(a.foot[j].y>5.2&&b.foot[j].y<=5.2&&rel(b)>0)land.push(b.knee[j]);
  }
  assert.ok(bob>=3.5&&bob<=5.1,`head bob ${bob.toFixed(2)} cm`);
  assert.ok(lowest>=-1&&highest<=1,`sole contact range ${lowest.toFixed(2)} to ${highest.toFixed(2)} cm`);
  assert.ok(slide<1,`flat sole slide ${slide.toFixed(2)} cm`);
  assert.ok(mid.length>=3&&mid.every(k=>k>=(speed>135?50:55)&&k<=(speed>135?66:65)),`mid-swing ${mid}`);
  assert.ok(land.length>=3&&land.every(k=>k>=8&&k<=(speed>135?24:15)),`landing ${land}`);
});
