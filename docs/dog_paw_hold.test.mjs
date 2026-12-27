// Standing still through a change of posture, a paw on the floor stays where it is and then steps (dog_paw_hold.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const NAMES=['front-near','front-far','rear-near','rear-far'],IDS=['狗-1','狗-2'],DT=1/60;

async function dog(id){
  const T=await import(pathToFileURL(modulePath).href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)).href);
  const {makeDogRig}=await import('./dog_rig.js'),looks=await import('./dog_looks.js');
  const {root,update}=makeDogRig(T,{id});
  const file=readFileSync(new URL(`./assets/dogs/${id==='狗-1'?'maji':'sara'}-sculpt-v5.glb`,import.meta.url));
  root.userData.mountSculpt(await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),''),looks);
  const legs=NAMES.map(n=>{
    const hip=root.getObjectByName(n+'-hip'),mesh=hip.getObjectByName('sculpt-'+hip.name).children[0];
    const p=mesh.geometry.attributes.position.array;let low=Infinity;
    for(let j=1;j<p.length;j+=3)low=Math.min(low,p[j]);
    const ids=[];for(let j=1;j<p.length;j+=3)if(p[j]<low+1.2)ids.push(j-1);
    return {mesh,ids};
  });
  const pads=()=>{root.updateMatrixWorld(true);return legs.map(({mesh,ids})=>{
    const p=mesh.geometry.attributes.position.array,sum=new T.Vector3();
    for(const j of ids){sum.x+=p[j];sum.y+=p[j+1];sum.z+=p[j+2];}
    return sum.divideScalar(ids.length).applyMatrix4(mesh.matrixWorld);
  });};
  // What is drawn, and the pose under it.
  const step=(pose,dt=DT)=>{
    update(dt,{x:0,y:0,heading:0,...pose});
    const drawn=pads();root.userData.pawHold.restore();const posed=pads();
    return {drawn,posed,off:drawn.map((p,i)=>p.distanceTo(posed[i]))};
  };
  const settle=state=>{let at;for(let i=0;i<300;i++)at=step({state,standImmediate:state==='stand'&&i<240});return at;};
  return {root,step,settle};
}
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// Distance each paw travels over the floor while on it.
function slid(frames,which){
  return [0,1,2,3].map(k=>frames.slice(1).reduce((n,f,i)=>{
    const a=frames[i][which][k],b=f[which][k];return a.y<1&&b.y<1?n+flat(a,b):n;},0));
}

test('getting up and lying down, the planted hind paws slide far less and end where they are posed',{skip},async()=>{
  for(const id of IDS)for(const [from,to,most] of [['down','stand',4],['stand','down',2],['sit','down',2]]){
    const d=await dog(id),frames=[d.settle(from)];
    for(let i=0;i<120;i++)frames.push(d.step({state:to}));
    const drawn=slid(frames,'drawn'),posed=slid(frames,'posed');
    for(const k of [2,3])assert.ok(drawn[k]<=Math.max(most,posed[k]*.3),`${id} ${from}>${to} ${NAMES[k]} slid ${drawn[k]} (posed ${posed[k]})`);
    assert.ok(Math.max(...frames.at(-1).off)<.01,`${id} ${from}>${to} ends as posed`);
    for(let i=1;i<frames.length;i++)for(let k=0;k<4;k++)
      assert.ok(frames[i].drawn[k].distanceTo(frames[i-1].drawn[k])<4,`${id} ${from}>${to} ${NAMES[k]} jumps in frame ${i}`);
    // Lying down, the forepaws slide out as they are posed.
    if(to==='down')assert.ok(frames.every(f=>f.off[0]<.05&&f.off[1]<.05),`${id} ${from}>${to} forepaws are not held`);
  }
});

test('every way a hold can end fades the offset out at a paw\'s pace',{skip},async()=>{
  const ends={
    walk:i=>({state:'walk',speed:40,x:i*40*DT,phase:i*.12}),
    chase:i=>({state:'chase',speed:100,x:i*100*DT,phase:i*.3}),
    turn:i=>({state:'stand',heading:i*1.5*DT}),
    scratch:i=>({state:'stand',activity:'scratch',actionTime:i*DT}),
    stretch:i=>({state:'stretch',actionTime:i*DT}),
    carried:()=>({state:'stand',airborne:true}),
    'another posture':()=>({state:'sit'}),
  };
  for(const [name,pose] of Object.entries(ends)){
    const d=await dog('狗-1');d.settle('down');
    let at;for(let i=0;i<21;i++)at=d.step({state:'stand'});
    assert.ok(Math.max(...at.off)>2,`${name}: paws are held to start with`);
    let was=at.off;
    for(let i=1;i<=100;i++){
      at=d.step(pose(i));
      // Another posture holds afresh; all the others only let go.
      if(name!=='another posture')at.off.forEach((o,k)=>assert.ok(o<=was[k]+.4&&was[k]-o<3.5,`${name}: ${NAMES[k]} ${was[k]} -> ${o}`));
      was=at.off;
      if(i===24&&name!=='another posture')assert.ok(Math.max(...at.off)<.6,`${name}: gone in 0.4 s, left ${at.off}`);
    }
    assert.ok(Math.max(...at.off)<.3,`${name}: nothing left over, ${at.off}`);
  }
});

test('a teleport or a long frame clears the offset at once',{skip},async()=>{
  for(const [name,pose,dt] of [['teleport',{state:'stand',x:80},DT],['long frame',{state:'stand'},.5]]){
    const d=await dog('狗-2');d.settle('down');
    let at;for(let i=0;i<21;i++)at=d.step({state:'stand'});
    assert.ok(Math.max(...at.off)>2,name);
    assert.ok(Math.max(...d.step(pose,dt).off)<.01,`${name}: drawn as posed`);
  }
});

test('a minute of the dogs\' own day: no paw jumps, and the pose under it is all that is left at rest',{skip,timeout:180000},async()=>{
  const {makeDogBrain}=await import('./dog_brain.js');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const random=Math.random;let seed=7;
  Math.random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  try{
    const brain=makeDogBrain(model,model.furniture.map(f=>({...f})));
    brain.setLivingRoom({hour:10,life:true,needs:brain.needs,dogLife:true,dogPair:true,tv:false,awake:false});
    const dogs={};for(const id of IDS)dogs[id]={...await dog(id),frames:[]};
    for(let i=0;i<3600;i++){
      if(i%240===60)brain.playTrick(IDS[(i/240|0)%2],['sit','down'][(i/480|0)%2]);
      if(i%900===700)brain.playEnd();
      brain.update(DT);
      for(const p of brain.poses){
        const d=dogs[p.id];d.root.position.y=p.elevation||0;d.root.userData.airborne=!!p.airborne;
        d.frames.push(d.step({...p,x:p.x-600,y:p.y-280,rigOrigin:{x:600,y:280}}));
      }
    }
    let held=0;
    for(const id of IDS){
      const f=dogs[id].frames;
      const stride=(i,k,which)=>f[i][which][k].distanceTo(f[i-1][which][k]);
      for(let i=1;i<f.length;i++)for(let k=0;k<4;k++){
        if(f[i].off[k]>1)held++;
        const c=stride(i,k,'drawn');if(c<=4)continue;
        let most=0;for(let j=Math.max(1,i-6);j<=Math.min(f.length-1,i+6);j++)most=Math.max(most,stride(j,k,'posed'));
        assert.ok(c<=most+1,`${id} ${NAMES[k]} frame ${i}: ${c} (posed ${most})`);
      }
    }
    assert.ok(held>0,'the run held a paw at least once');
  }finally{Math.random=random;}
});
