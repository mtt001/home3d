import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('feeding lowers the spout over both bowls with planted feet and continuous joints', {skip}, async()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(m,()=>m.furniture);
  const life={...station('feed',m.furniture,nav,nav.spawn()),id:'feed',weight:1,choreography:true};
  const {avatar,THREE:T,bone}=await load();
  const v=()=>new T.Vector3(), p=v(), q=v(), feet=[bone('footl'),bone('footr')];
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const soles=feet.map((foot,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]);
    const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
    return Array.from({length:part.vertexCount},(_,j)=>v()
      .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
  });
  const soleRange=[[],[]];
  const joints=['abdomen','torso','upperlegl','upperlegr','lowerlegl','lowerlegr','upperarml','upperarmr'].map(bone);
  let prevFeet,prevQ,maxSlide=0,maxStep=0,peak,kneeClear=Infinity,torsoClear=Infinity;
  const pours=[[],[]];
  for(let f=0;f<840;f++){
    life.t=f/60;
    avatar.update({visible:true,dt:1/60,x:life.end.x,z:life.end.y,yaw:life.yaw,life});
    const now=feet.map(b=>b.getWorldPosition(v())), rotations=joints.map(b=>b.quaternion.clone());
    if(prevFeet&&f>60)for(let i=0;i<2;i++)maxSlide=Math.max(maxSlide,now[i].distanceTo(prevFeet[i]));
    if(prevQ&&f>60)for(let i=0;i<joints.length;i++){const a=rotations[i].angleTo(prevQ[i])*180/Math.PI;if(a>maxStep){maxStep=a;peak=[f,i]}}
    prevFeet=now;prevQ=rotations;
    if(f>60&&f%30===0)for(let i=0;i<2;i++){
      const y=Math.min(...soles[i].map(s=>p.copy(s).applyMatrix4(feet[i].matrixWorld).y));
      soleRange[i].push(y);
    }
    for(let j=0;j<2;j++)if(life.t>=3.7+5*j&&life.t<=5.3+5*j){
      const spout=avatar.root.getObjectByName('life-feed-spout');
      const bowl=avatar.root.getObjectByName('life-serving-'+j).parent;
      spout.getWorldPosition(p);bowl.localToWorld(q.set(0,14,0));
      pours[j].push({gap:p.y-q.y,aim:Math.hypot(p.x-q.x,p.z-q.z)});
      const jar=avatar.root.getObjectByName('life-feed-vessel');
      for(const side of ['l','r']){
        const k=jar.worldToLocal(bone('lowerleg'+side).getWorldPosition(v()));
        kneeClear=Math.min(kneeClear,Math.hypot(k.x/1.26,k.z,Math.max(0,Math.abs(k.y)-10))-6.5);
      }
      const a=bone('abdomen').getWorldPosition(v()), b=bone('neck').getWorldPosition(v());
      const center=jar.getWorldPosition(v());
      torsoClear=Math.min(torsoClear,new T.Line3(a,b).closestPointToPoint(center,true,v()).distanceTo(center)-18);
    }
  }
  const ranges=pours.map(a=>({gap:[Math.min(...a.map(x=>x.gap)),Math.max(...a.map(x=>x.gap))],aim:Math.max(...a.map(x=>x.aim))}));
  const soleCm=soleRange.map(a=>[Math.min(...a),Math.max(...a)]);
  console.log(JSON.stringify({ranges,maxSlide,maxStep,peak,kneeClear,torsoClear,soleCm}));
  for(const r of ranges){assert.ok(r.gap[0]>=20&&r.gap[1]<=30,JSON.stringify(r));assert.ok(r.aim<2)}
  assert.ok(maxSlide<0.5&&maxStep<8);
  assert.ok(kneeClear>0&&torsoClear>0);
  assert.ok(soleCm.every(([lo,hi])=>lo>=-.06&&hi<.45));
});

test('stance follows actual refills, including a skipped first pour', {skip}, async()=>{
  const {avatar,bone,THREE:T}=await load();
  const life={id:'feed',weight:1,choreography:true,dining:{remaining:[1,1],eaten:[0,0]}};
  let lo=Infinity,hi=-Infinity;
  const baseline=[];
  for(let f=0;f<660;f++){
    life.t=f/60;
    avatar.update({visible:true,dt:1/60,x:0,z:0,yaw:0,life});
    const y=bone('hips').getWorldPosition(new T.Vector3());
    baseline.push(y.y);
    lo=Math.min(lo,y.y);hi=Math.max(hi,y.y);
  }
  console.log({emptyHipRange:hi-lo});
  assert.ok(hi-lo<5);
  life.dining={remaining:[1,0.5],eaten:[0,0]};
  let first=0,second=0;
  for(let f=0;f<660;f++){
    life.t=f/60;
    avatar.update({visible:true,dt:1/60,x:0,z:0,yaw:0,life});
    const drop=baseline[f]-bone('hips').getWorldPosition(new T.Vector3()).y;
    if(f===270)first=drop;
    if(f===552)second=drop;
  }
  console.log({skippedDrop:first,partialDrop:second});
  assert.ok(Math.abs(first)<3&&second>20);
});
