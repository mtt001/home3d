// Two dogs and one sofa: each to a place of its own, leaps that start clear of the armchair,
// with the paws planted while a dog lies down.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogBrain} from './dog_brain.js';
import {sofaSeats,beginVisit,visitPose} from './dog_sofa.js';

const model=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const IDS=['狗-1','狗-2'],DT=1/30;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function seeded(seed,run){
  const random=Math.random;let s=seed*7919+13;
  Math.random=()=>(s=(s*16807)%2147483647)/2147483647;
  try{return run();}finally{Math.random=random;}
}

test('at night a dog asked onto the sofa never takes, or jumps onto, the other\'s place',()=>seeded(1,()=>{
  const m=model(),b=makeDogBrain(m,m.furniture,{seed:1});
  const room={hour:22,tuckIn:true,life:true,dogLife:true,dogPair:true,needs:b.needs,tv:false,awake:false};
  b.setLivingRoom(room);
  let job,both=0;
  for(let i=0;i<160/DT;i++){
    const t=i*DT,who=IDS[(t/40|0)%2],cycle=t%40;
    if(Math.abs(cycle-5)<DT/2)b.playTrick(who,'sit');
    if(Math.abs(cycle-12)<DT/2){b.playEnd();job=b.requestSofa(who);}
    if(i%30===0&&cycle>12)job?.state;
    const [a,c]=b.update(DT);
    if(a.sofa==='sleep'&&c.sofa==='sleep'){both++;assert.ok(gap(a,c)>=50,`t=${t.toFixed(1)}: asleep ${gap(a,c).toFixed(0)} cm apart`);}
  }
  assert.ok(both>300,'both dogs slept on the sofa');
}));

test('every leap onto the armchair starts clear of its seat',()=>{
  for(const seed of [1,5])seeded(seed,()=>{
    const m=model(),furniture=m.furniture.filter(f=>!['sofa','daybed','foldchair'].includes(f.category));
    const f=furniture.find(f=>f.id==='客廳-1'),b=makeDogBrain(m,furniture,{seed});
    b.setLivingRoom({hour:14,life:true,dogLife:true,dogPair:true,needs:b.needs,tv:false});
    let leaps=0;const was={};
    for(let i=0;i<150*60;i++)for(const p of b.update(1/60)){
      if(p.sofa==='crouch'&&was[p.id]!=='crouch'){leaps++;assert.ok(gap(p,f)>=70,`seed ${seed}: crouched ${gap(p,f).toFixed(0)} cm from the chair`);}
      was[p.id]=p.sofa;
    }
    assert.ok(leaps>0,'the chair is still used');
  });
});

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
async function dog(id){
  const T=await import(pathToFileURL(modulePath).href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)).href);
  const {makeDogRig}=await import('./dog_rig.js'),looks=await import('./dog_looks.js');
  const {root,update}=makeDogRig(T,{id});
  const file=readFileSync(new URL(`./assets/dogs/${id==='狗-1'?'maji':'sara'}-sculpt-v5.glb`,import.meta.url));
  root.userData.mountSculpt(await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),''),looks);
  const legs=['front-near','front-far','rear-near','rear-far'].map(n=>{
    const hip=root.getObjectByName(n+'-hip'),mesh=hip.getObjectByName('sculpt-'+hip.name).children[0];
    const p=mesh.geometry.attributes.position.array;let low=Infinity;
    for(let j=1;j<p.length;j+=3)low=Math.min(low,p[j]);
    const ids=[];for(let j=1;j<p.length;j+=3)if(p[j]<low+1.2)ids.push(j-1);
    return {hip,mesh,ids};
  });
  const v=new T.Vector3();
  const soles=()=>legs.map(({mesh,ids})=>{
    const a=mesh.geometry.attributes.position;let x=0,y=Infinity,z=0;
    for(const j of ids){v.fromBufferAttribute(a,j/3).applyMatrix4(mesh.matrixWorld);x+=v.x;z+=v.z;y=Math.min(y,v.y);}
    return {x:x/ids.length,y,z:z/ids.length};
  });
  const step=(dt,p)=>{root.position.y=p.elevation||0;root.userData.airborne=!!p.airborne;update(dt,p);root.updateMatrixWorld(true);};
  return {root,legs,soles,step};
}

// A whole visit to the daybed, and what each planted paw travels while the dog lies down.
test('lying down on the sofa, no planted paw slides more than 3 cm',{skip},async()=>{
  const bed=model().furniture.find(f=>f.category==='daybed');
  for(const id of IDS)for(const fps of [30,60])for(const [index,slot] of sofaSeats(bed).entries()){
    const d=await dog(id),from=slot.approach,v=beginVisit(slot,from,()=>.7,false,null);
    for(let i=0;i<fps;i++)d.step(1/fps,{x:from.x,y:from.y,state:'stand',speed:0,heading:v.landing});
    const sum=[0,0,0,0];let was=null,lying=0;
    for(let i=0;i<fps*12&&lying<fps*4;i++){
      const p=visitPose(v,1/fps,false,false,false);
      d.step(1/fps,p);
      if(p.sofa!=='settle'&&p.sofa!=='sleep')continue;
      lying++;
      const now=d.soles();
      if(was)now.forEach((s,k)=>{if(s.y-p.elevation<1&&was[k].y-p.elevation<1)sum[k]+=Math.hypot(s.x-was[k].x,s.z-was[k].z);});
      was=now;
    }
    assert.ok(lying>=fps*4);
    sum.forEach((n,k)=>assert.ok(n<=3,`${id} place ${index} at ${fps} fps: paw ${k} slid ${n.toFixed(1)} cm`));
  }
});

// Against a second rig with no pins, given the same frames: a planted paw never waits long behind its pose,
// and its leg is never turned far to keep it there.
test('after a change of pose no paw trails for long and no leg is twisted to hold it',{skip},async()=>{
  const chair=model().furniture.find(f=>f.id==='客廳-1'),[slot]=sofaSeats(chair,'v13');
  const street={x:slot.seat.x+300,y:slot.seat.y};
  for(const id of IDS)for(const fps of [30,60]){
    const d=await dog(id),posed=await dog(id);
    const from={x:740,y:160},v=beginVisit({...slot,street,barkAt:Infinity},from,()=>.5,false,null);
    const frame=p=>{d.step(1/fps,p);posed.root.userData.aloft=999;posed.step(1/fps,p);};
    for(let i=0;i<fps;i++)frame({x:from.x,y:from.y,state:'stand',speed:0,heading:v.landing});
    const long=[0,0,0,0];
    for(let i=0;i<fps*9;i++){
      const p=visitPose(v,1/fps,false,false,false);
      frame(p);
      const a=d.soles(),b=posed.soles();
      a.forEach((s,k)=>{
        long[k]=Math.hypot(s.x-b[k].x,s.z-b[k].z)>4?long[k]+1/fps:0;
        assert.ok(long[k]<=.3+1e-6,`${id} ${fps} fps ${p.sofa}: paw ${k} behind for ${long[k].toFixed(2)} s`);
        const turn=d.legs[k].hip.quaternion.angleTo(posed.legs[k].hip.quaternion)*180/Math.PI;
        assert.ok(turn<=36,`${id} ${fps} fps ${p.sofa}: leg ${k} turned ${turn.toFixed(0)} degrees from its pose`);
      });
    }
  }
});
