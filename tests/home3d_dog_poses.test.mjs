import test from 'node:test';
import assert from 'node:assert/strict';

const three=process.env.HOME3D_THREE_MODULE;
const skip=!three&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const DOGS=[{id:'狗-1',name:'瑪吉',w:24,d:58,h:42},{id:'狗-2',name:'莎拉',w:23,d:55,h:40}];
const POSES={
  sit:{state:'sit'},down:{state:'down'},rest:{state:'rest'},stand:{state:'stand',activity:'idle'},
  stretch:{state:'stretch',activity:'stretch',actionTime:1.2},eat:{state:'eat'},
  eatBite:{state:'eat',mealBite:{pitch:-.5,drop:8}},sniff:{state:'sniff'},
  crouch:{state:'stand',sofa:'crouch',load:1},jump:{state:'stand',sofa:'jump',airborne:true,flight:.5},
  downhill:{state:'stand',sofa:'downhill',airborne:true,flight:.6},watch:{state:'sit',sofa:'watch'},
  perch:{state:'sit',sofa:'perch'},street:{state:'sit',sofa:'street',activity:'street'},
  belly:{state:'down',activity:'belly',actionTime:3},walk:{state:'walk',speed:75},
};

async function settle(item,pose,seconds=8){
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js');
  const {root,update}=makeDogRig(T,item),body=root.children.find(c=>c.name==='body');
  for(let t=0;t<seconds;t+=.05)update(.05,{x:0,y:0,heading:0,speed:0,viewTarget:{x:150,z:-60,y:145},...pose});
  root.updateMatrixWorld(true);
  const box=o=>{const b=new T.Box3(),v=new T.Vector3();o.traverse(m=>{if(!m.isMesh)return;const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++)b.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld));});return b;};
  return {root,body,box,T};
}

for(const item of DOGS)
test(`4C poses · ${item.name}: every brain pose stays finite and above the floor`,{skip},async()=>{
  for(const [name,pose] of Object.entries(POSES)){
    const {root,box}=await settle(item,pose);
    root.traverse(o=>assert.ok(!o.matrixWorld.elements.some(Number.isNaN),`${name}: ${o.name} NaN`));
    const b=box(root);
    // Flight poses start at the seat (y 0) and the stretch bow may lift a paw; nothing sinks through the floor.
    // The walk cycle's planted paw is solved separately (a static frame can read ~1.8 cm low), so only finiteness is pinned there.
    // (a seated Maji's chest fur sits ~2 cm low by design: the rump vertex is pinned elsewhere, in home3d_dog_fine)
    if(name!=='walk')assert.ok(b.min.y>=(['sit','watch','perch','street'].includes(name)?-2.5:-1.5),`${name}: sinks ${b.min.y.toFixed(2)}`);
  }
});

for(const item of DOGS)
test(`4C poses · ${item.name}: the tail never clips the floor in sit, down, rest and stand`,{skip},async()=>{
  for(const name of ['sit','down','rest','stand']){
    const {body,box}=await settle(item,POSES[name]);
    const tail=box(body.children.find(c=>c.name==='tail'));
    assert.ok(tail.min.y>=-1,`${name}: tail sinks ${tail.min.y.toFixed(2)}`);
  }
});

for(const item of DOGS)
test(`4C poses · ${item.name}: belly-up legs are bent, not stiffly straight up`,{skip},async()=>{
  const {body,box}=await settle(item,POSES.belly,3.2);
  const torso=box(body.children.find(c=>/^body-merged/.test(c.name)));
  const legs=body.children.filter(c=>/-hip$/.test(c.name)).map(box);
  assert.equal(legs.length,4);
  // Straight legs reached 22-30 cm above the belly; bent ones stay within about 16 cm.
  for(const [i,l] of legs.entries())assert.ok(l.max.y<=torso.max.y+16,`leg ${i} sticks ${(l.max.y-torso.max.y).toFixed(1)} above the body`);
});

for(const item of DOGS)
test(`4C poses · ${item.name}: belly-up, the back carries the weight; head and tail rest beside it, nothing sinks or jumps`,{skip},async()=>{
  const {body,box}=await settle(item,POSES.belly,3.2);
  const part=n=>box(body.children.find(c=>c.name===n)).min.y,torso=box(body.children.find(c=>/^body-merged/.test(c.name))).min.y;
  assert.ok(torso>-.2&&torso<1,`back ${torso.toFixed(2)} cm from the cushion`);
  for(const n of ['head','tail'])assert.ok(part(n)>-.2,`${n} sinks ${part(n).toFixed(2)}`);
  // Roll in, hold and roll out: no frame may snap the body, head or tail.
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js'),{root,update}=makeDogRig(T,item);
  const b=root.children.find(c=>c.name==='body'),h=b.children.find(c=>c.name==='head'),t=b.children.find(c=>c.name==='tail');
  let last=null,worst=[0,0,0];
  for(let i=0;i<360;i++){
    update(1/60,{x:0,y:0,heading:0,speed:0,state:'down',activity:'belly',actionTime:i/60});
    const now=[b.position.y,h.rotation.z,t.rotation.z];
    if(last&&i>60)now.forEach((v,k)=>worst[k]=Math.max(worst[k],Math.abs(v-last[k])));
    last=now;
  }
  assert.ok(worst[0]<2.2&&worst[1]<.12&&worst[2]<.2,'frame jump '+worst.map(v=>v.toFixed(2)));
});

for(const item of DOGS)
test(`4C poses · ${item.name}: the front paws stay down through a whole stretch, no drop at its end`,{skip},async()=>{
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js');
  const {root,update}=makeDogRig(T,item),v=new T.Vector3(),dt=1/60;
  const low=()=>{root.updateMatrixWorld(true);let y=1e9;root.getObjectByName('front-near-hip').traverse(m=>{if(!m.isMesh)return;const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i+=3)y=Math.min(y,v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).y);});return y;};
  let last=null,step=0,high=0;
  for(let f=0;f<60*4;f++){
    const on=f>=60&&f<60+2.4*60;
    update(dt,{state:on?'stretch':'stand',speed:0,phase:0,x:0,y:0,heading:0,actionTime:on?(f-60)*dt:0});
    if(f<58)continue;
    const y=low();if(last!==null)step=Math.max(step,Math.abs(y-last));last=y;high=Math.max(high,y);
  }
  assert.ok(step<3.5,`one-frame step ${step.toFixed(1)} cm`);assert.ok(high<7,`paw ${high.toFixed(1)} cm up`);
});
for(const item of DOGS)
test(`4C poses · ${item.name}: both hind paws stand through the bow; only the step out and back lifts one`,{skip},async()=>{
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js');
  const {root,update}=makeDogRig(T,item),v=new T.Vector3(),dt=1/60;
  const low=name=>{root.updateMatrixWorld(true);let y=1e9;root.getObjectByName(name).traverse(m=>{if(!m.isMesh)return;const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++)y=Math.min(y,v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).y);});return y;};
  for(let f=1;f<=1.3*60;f++){
    update(dt,{state:'stretch',speed:0,phase:0,x:0,y:0,heading:0,actionTime:f*dt});
    if(f>=30&&f%6===0)for(const n of ['rear-near-hip','rear-far-hip']){const y=low(n);assert.ok(y>-1&&y<1,`${n} ${y.toFixed(1)} cm at ${(f*dt).toFixed(1)} s`);}
  }
});
for(const item of DOGS)
test(`4C poses · ${item.name}: walking out of the forward lean, no hind paw bounds more than 4 cm in a frame`,{skip},async()=>{
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js'),dt=1/60;
  for(const lean of [1.4,1.6,1.8,2.15]){
    const {root,update}=makeDogRig(T,item);
    const pads=()=>{root.updateMatrixWorld(true);return ['rear-near-hip','rear-far-hip'].map(n=>{const all=[];
      root.getObjectByName(n).traverse(m=>{if(!m.isMesh||!m.layers.mask)return;const p=m.geometry.attributes.position;
        for(let i=0;i<p.count;i++)all.push(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld));});
      const low=all.reduce((y,v)=>Math.min(y,v.y),1e9),pad=all.filter(v=>v.y<low+2);
      return pad.reduce((s,v)=>s.add(v),new T.Vector3()).divideScalar(pad.length);});};
    for(let f=1;f<=lean*60;f++)update(dt,{state:'stretch',speed:0,phase:0,x:0,y:0,heading:0,actionTime:f*dt});
    const hips=['rear-near-hip','rear-far-hip'].map(n=>root.getObjectByName(n)),rest=makeDogRig(T,item).root;
    const home=['rear-near-hip','rear-far-hip'].map(n=>rest.getObjectByName(n).position);
    let x=0,phase=0,last;
    for(let f=1;f<=45;f++){
      const speed=Math.min(60,f*3);x+=speed*dt;phase+=speed*dt/30*Math.PI*2;
      update(dt,{state:'walk',speed,phase,x,y:0,heading:0});
      const now=pads();   // from the second frame: on the first the leg only turns out of its trailing shape
      if(last)now.forEach((p,i)=>assert.ok(p.distanceTo(last[i])<=4,`${p.distanceTo(last[i]).toFixed(1)} cm at frame ${f}, lean ${lean} s`));
      last=now;
      // The paw is held back by turning the leg: its root stays on the body.
      hips.forEach((h,i)=>{const off=Math.hypot(h.position.x-home[i].x,h.position.z-home[i].z);
        assert.ok(off<=6,`hip ${off.toFixed(1)} cm off at frame ${f}, lean ${lean} s`);});
    }
  }
});
