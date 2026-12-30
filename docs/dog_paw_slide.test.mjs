import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogBrain} from './dog_brain.js';

// The real brain moves the real rig. While a paw is on the floor, the drawn sole must not travel over it.
const modulePath=process.env.HOME3D_THREE_MODULE,skip=!modulePath&&'Set HOME3D_THREE_MODULE';
const raw=readFileSync(new URL('./model.json',import.meta.url),'utf8');
const NAMES=['front-near','front-far','rear-near','rear-far'];
async function dog(id){
  const T=await import(pathToFileURL(modulePath).href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)));
  const {makeDogRig,DOG_SCULPT}=await import('./dog_rig.js');
  const bytes=readFileSync(new URL(DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
  const sculpt=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const model=JSON.parse(raw),brain=makeDogBrain(model,model.furniture,{seed:3});
  brain.setLivingRoom({hour:14,life:true,dogLife:true,needs:true,owner:{x:780,y:330,yaw:0},ownerActivity:null});
  const rig=makeDogRig(T,brain.getDogItems().find(d=>d.id===id));rig.root.userData.mountSculpt(sculpt);
  const soles=NAMES.map(n=>{
    const mesh=rig.root.getObjectByName(`sculpt-${n}-hip`).children[0],at=mesh.geometry.attributes.position;
    let low=Infinity;for(let j=0;j<at.count;j++)low=Math.min(low,at.getY(j));
    const ids=[];for(let j=0;j<at.count;j++)if(at.getY(j)<low+1.2)ids.push(j);
    return {mesh,ids};
  });
  const sole=({mesh,ids})=>{
    const p=new T.Vector3(),q=new T.Vector3();let low=Infinity;
    for(const j of ids){q.fromBufferAttribute(mesh.geometry.attributes.position,j);p.add(q);low=Math.min(low,q.applyMatrix4(mesh.matrixWorld).y);}
    p.divideScalar(ids.length).applyMatrix4(mesh.matrixWorld);p.low=low;return p;
  };
  let fps=30,extra={},worst=0,run=[0,0,0,0],last=[null,null,null,null];
  const here=()=>brain.poses.find(p=>p.id===id);
  const frame=()=>{
    const pose=brain.update(1/fps).find(p=>p.id===id);
    rig.root.position.y=pose.elevation||0;
    rig.update(1/fps,{...pose,...extra});rig.root.updateMatrixWorld(true);
    soles.forEach((s,i)=>{
      const p=sole(s),on=!!rig.root.userData.pawContacts[i]||pose.speed<8&&p.low-rig.root.position.y<.6;
      if(!on||pose.airborne){last[i]=null;return;}
      run[i]=last[i]?run[i]+Math.hypot(p.x-last[i].x,p.z-last[i].z):0;
      worst=Math.max(worst,run[i]);last[i]=p;
    });
    return pose;
  };
  const secs=s=>{for(let i=0;i<Math.round(s*fps);i++)frame();};
  brain.playMove(id,{x:760,y:200},90);
  for(let i=0;i<fps*15&&!here().playArrived;i++)frame();
  brain.playHold(id,0,'stand');secs(2);
  return {brain,rig,here,secs,sole:()=>soles.map(sole),
    start(rate=30){fps=rate;worst=0;last=[null,null,null,null];},set extra(v){extra=v;},get worst(){return worst;}};
}

for(const [id,name] of [['狗-1','瑪吉'],['狗-2','莎拉']])for(const fps of [30,60]){
  test(`${name}: planted paws do not slide walking, turning and chasing at ${fps} fps`,{skip},async()=>{
    const d=await dog(id),at=d.here();
    d.start(fps);d.brain.playMove(id,{x:at.x+150,y:at.y+40},75);d.secs(4);
    assert.ok(d.worst<=1.7,'walking '+d.worst.toFixed(1));
    d.brain.playHold(id,d.here().heading,'stand');d.secs(1);
    d.start(fps);d.brain.playHold(id,d.here().heading+Math.PI*.9,'stand');d.secs(2.5);
    assert.ok(d.worst<=1.5,'turning on the spot '+d.worst.toFixed(1));
    const b=d.here().heading;
    d.start(fps);d.brain.playMove(id,{x:d.here().x+Math.cos(b+2.6)*140,y:d.here().y+Math.sin(b+2.6)*140},60);d.secs(4);
    assert.ok(d.worst<=1.5,'turning sharply '+d.worst.toFixed(1));
  });
  test(`${name}: paws are stepped, not dragged, sitting down and after a scratch at ${fps} fps`,{skip},async()=>{
    const d=await dog(id),h=d.here().heading;
    d.start(fps);d.brain.playHold(id,h,'sit');d.secs(3);
    assert.ok(d.worst<=2,'sitting down '+d.worst.toFixed(1));
    d.brain.playHold(id,h,'stand');d.secs(2.5);
    d.start(fps);d.extra={activity:'scratch',actionTime:1};d.secs(2.2);d.extra={};d.brain.playHold(id,h,'sit');d.secs(3);
    assert.ok(d.worst<=2,'scratch then sit '+d.worst.toFixed(1));
  });
}

test('a paw is not dragged after the dog is moved elsewhere or a jump is cut off',{skip},async()=>{
  for(const id of ['狗-1','狗-2']){
    const d=await dog(id),{rig}=d;
    const check=label=>{
      rig.root.updateMatrixWorld(true);
      for(const p of d.sole())assert.ok(Math.hypot(p.x-rig.root.position.x,p.z-rig.root.position.z)<45,label);
    };
    const pose={state:'stand',x:100,y:100,heading:0,speed:0};
    for(let i=0;i<30;i++)rig.update(1/30,pose);
    rig.update(1/30,{...pose,x:500,y:400});check('teleport');
    for(let i=0;i<10;i++)rig.update(1/30,{...pose,x:500,y:400,airborne:true});
    rig.update(1/30,{...pose,x:580,y:400});check('interrupted jump');
  }
});
