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

// A dog that is standing about never floats: the pins' steps wait for the paws the pose already lifts.
// (Tug is left out: its pose alone lifts all four.)
for(const [id,name] of [['狗-1','瑪吉'],['狗-2','莎拉']])for(const fps of [30,60]){
  test(`${name}: a slow dog keeps paws on the floor, stretching and turning on the spot at ${fps} fps`,{skip},async()=>{
    for(const [label,pose] of [['stretch',{state:'stretch'}],...['gaze','sniff','lick','shake'].map(a=>[a+' turning',{activity:a,turn:2}])]){
      const d=await dog(id),{rig}=d,at={state:'stand',x:0,y:0,heading:0,speed:0};
      for(let i=0;i<fps*2;i++)rig.update(1/fps,at);
      let floating=0;
      for(let i=0;i<fps*4;i++){
        rig.update(1/fps,{...at,...pose,actionTime:i/fps,heading:(pose.turn||0)*i/fps});rig.root.updateMatrixWorld(true);
        // (The first frame changes the pose at once.)
        if(i&&d.sole().every(p=>p.low-rig.root.position.y>.9))floating++;
      }
      assert.equal(floating,0,label+': frames with all four paws up');
    }
  });
}

// The ground runs back under a dog that only walks in place: a planted paw goes back with it, its whole stride.
test('walking in place keeps every paw its whole stride',{skip},async()=>{
  for(const [id,least] of [['狗-1',24],['狗-2',26]]){
    const d=await dog(id),{rig}=d,lo=[1e9,1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9,-1e9];
    rig.update(1/30,{state:'stand',x:0,y:0,heading:0,speed:0});
    for(let i=0;i<150;i++){
      rig.update(1/30,{state:'walk',x:0,y:0,heading:0,speed:90,phase:i*.54});rig.root.updateMatrixWorld(true);
      if(i>60)d.sole().forEach((p,k)=>{lo[k]=Math.min(lo[k],p.x);hi[k]=Math.max(hi[k],p.x);});
    }
    hi.forEach((v,k)=>assert.ok(v-lo[k]>least,id+' paw '+k+' sweeps only '+(v-lo[k]).toFixed(1)));
  }
});

// Once a pose holds still, every paw is where that pose puts it: none waits behind for a turn to step.
// The reference is a second rig with no pins (`aloft`), given the same frames. Tug's pose rocks on its
// planted paws, so there a paw may stay within the 2.5 cm that starts a still step.
const SOFA={x:740,y:200,dx:.394,dy:-.919,edge:58.6,height:48.65},BED={x:780,y:180,dx:.86,dy:-.511,edge:63.4,height:42,support:{x:896,y:163,w:98,d:191,angle:0}};
const HELD={
  'watching the street from the sofa':{state:'sit',activity:'street',sofa:'street',surface:SOFA,elevation:48.65},
  'asleep on the sofa':{state:'down',sofa:'sleep',surface:BED,elevation:42},
  lie:{state:'down'},sit:{state:'sit'},scratch:{state:'sit',activity:'scratch'},stretch:{state:'stretch'},
  tug:{state:'stand',tug:1},drink:{state:'eat'},carried:{state:'stand',elevation:60,aloft:60},
};
for(const [id,name] of [['狗-1','瑪吉'],['狗-2','莎拉']]){
  test(`${name}: no paw is left behind in a held pose`,{skip},async()=>{
    for(const [label,pose] of Object.entries(HELD))for(const fps of [30,60]){
      const d=await dog(id),posed=await dog(id),both=[d,posed];
      posed.rig.root.userData.aloft=999;
      const frame=p=>both.forEach(e=>{e.rig.root.position.y=p.elevation||0;e.rig.update(1/fps,p);e.rig.root.updateMatrixWorld(true);});
      const at={x:0,y:0,heading:0,speed:0,state:'stand'};
      // Standing, then a turn on the spot (the paws are planted), then the pose.
      for(let i=0;i<fps*2;i++)frame({...at,heading:Math.min(1,i/fps)*1.5});
      let far=0;
      for(let i=0;i<fps*3;i++){
        d.rig.root.userData.aloft=pose.aloft||0;
        frame({...at,heading:1.5,...pose,actionTime:1.5});
        if(i>=fps*1.5){const want=posed.sole();d.sole().forEach((q,k)=>far=Math.max(far,Math.hypot(q.x-want[k].x,q.z-want[k].z)));}
      }
      assert.ok(far<=(label==='tug'?2.5:1),`${label} at ${fps} fps: a paw ${far.toFixed(1)} cm from its place`);
    }
  });
}

// (The rig's own short steps still trail by a few cm, as they did before the pins.)
test('paws travel with a dog carried in his arms',{skip},async()=>{
  for(const id of ['狗-1','狗-2']){
    const d=await dog(id),{rig}=d,pose={state:'stand',x:0,y:0,heading:0,speed:0};
    for(let i=0;i<60;i++)rig.update(1/30,pose);
    rig.root.updateMatrixWorld(true);
    const first=d.sole().map(p=>p.x);
    let far=0;
    for(let i=1;i<=60;i++){
      rig.update(1/30,{...pose,x:i});rig.root.position.y=60;rig.root.userData.aloft=60;rig.root.updateMatrixWorld(true);
      if(i>20)d.sole().forEach((p,k)=>far=Math.max(far,Math.abs(p.x-i-first[k])));
    }
    assert.ok(far<7,id+' paw left behind '+far.toFixed(1));
  }
});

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
