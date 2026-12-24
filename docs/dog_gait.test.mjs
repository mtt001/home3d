import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const LEGS=['rear-near','front-near','rear-far','front-far'];

// The order in which the paws reach forward and land, over a few strides.
async function footfalls(id,speed){
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig}=await import('./dog_rig.js');
  const {root,update}=makeDogRig(T,{id});
  const hips=LEGS.map(n=>root.getObjectByName(n+'-hip')),before=[[],[],[],[]],order=[];
  for(let i=0;i<300;i++){
    const x=i*speed/60;
    update(1/60,{state:'walk',speed,x,y:0,heading:0,phase:x*2*Math.PI/35});
    hips.forEach((hip,j)=>{
      const h=before[j];h.push(hip.rotation.z);
      // Forward-most sweep (hip angle at its peak) is the touchdown.
      if(i>120&&h.at(-2)>h.at(-3)&&h.at(-2)>=h.at(-1))order.push(j);
    });
  }
  return order;
}

test('a walking dog places hind then fore on the same side (lateral sequence)',{skip},async()=>{
  for(const id of ['狗-1','狗-2']){
    const order=await footfalls(id,45);
    assert.ok(order.length>8);
    for(let i=1;i<order.length;i++)
      assert.equal(order[i],(order[i-1]+1)%4,`${id}: ${order.map(j=>LEGS[j]).join(' → ')}`);
  }
});

test('both production paws and procedural fallback stay within gait motion gates across six situations',{skip},async()=>{
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig,DOG_SCULPT}=await import('./dog_rig.js');
  const {GLTFLoader}=await import(pathToFileURL(path.join(path.dirname(path.dirname(modulePath)),'examples/jsm/loaders/GLTFLoader.js')).href);
  const cases={
    slow:{speed:24},fast:{speed:48},trot:{speed:72},pivot:{speed:0},curve:{speed:42},stairs:{speed:35},
  };
  const sample=async(id,file,variant,mode)=>{
    const {root,update}=makeDogRig(T,{id});
    if(variant==='sculpt'){
      const bytes=await fs.readFile(new URL(`./${DOG_SCULPT[file].url}`,import.meta.url));
      const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
      root.userData.mountSculpt(await new GLTFLoader().parseAsync(buffer,new URL('./assets/dogs/',import.meta.url).href));
    }
    // Contact array groups front paws first, LEGS follows touchdown order.
    const contactIndex=[2,0,3,1];
    const hips=LEGS.map(n=>root.getObjectByName(`${n}-hip`)),body=root.getObjectByName('body'),head=root.getObjectByName('head');
    const previous=hips.map(()=>null),wasOn=hips.map(()=>false),lastStep=hips.map(()=>null),intervals=hips.map(()=>[]);
    const gaps=[],slides=[],heights=[],bodyY=[],headPitch=[];
    const floor=(x)=>Math.floor(x/25)*12;
    let x=0,y=0;
    for(let frame=0;frame<300;frame++){
      const t=frame/60,pivot=mode==='pivot',stairs=mode==='stairs',curve=mode==='curve';
      const speed=cases[mode].speed,heading=pivot?Math.sin(t*1.2)*1.1:curve?.6*t:0;
      x+=speed/60*Math.cos(heading);y+=speed/60*Math.sin(heading);
      root.position.y=stairs?x*12/25-6:0;
      update(1/60,{state:pivot?'stand':'walk',speed,x,y,heading,phase:speed*t*.18,pawFloor:stairs?floor:undefined});
      root.updateMatrixWorld(true);
      if(frame<60)continue;
      bodyY.push(body.position.y);
      headPitch.push((head.rotation.z+body.rotation.z)*180/Math.PI);
      hips.forEach((hip,j)=>{
        const front=j===1||j===3,w=id==='狗-2'?23:24,p=new T.Vector3(w*(front?.045:-.023),-42*.401,0).applyMatrix4(hip.matrixWorld);
        const ground=stairs?floor(p.x):0,low=root.userData.lowest(hip),on=!!root.userData.pawContacts?.[contactIndex[j]]||(!speed&&Math.abs(low-ground)<.8);
        if(on)gaps.push(Math.abs(low-ground));
        if(previous[j]&&on&&wasOn[j])slides.push(Math.hypot(p.x-previous[j].x,p.z-previous[j].z));
        if(on&&!wasOn[j]&&lastStep[j]!==null)intervals[j].push(t-lastStep[j]);
        if(on&&!wasOn[j])lastStep[j]=t;
        previous[j]=p;wasOn[j]=on;heights.push(Math.abs(low-ground));
      });
    }
    const mean=a=>a.length?a.reduce((sum,n)=>sum+n,0)/a.length:0;
    const max=a=>a.length?Math.max(...a):0;
    const sideMeans=[mean([mean(intervals[0]),mean(intervals[1])]),mean([mean(intervals[2]),mean(intervals[3])])];
    return {samples:slides.length,gap:mean(gaps),slide:mean(slides),slideMax:max(slides),heightMax:max(heights),bob:Math.max(...bodyY)-Math.min(...bodyY),head:Math.max(...headPitch)-Math.min(...headPitch),intervals:intervals.map(mean),sideMeans};
  };
  for(const id of ['狗-1','狗-2'])for(const [variant,file] of [['sculpt',id==='狗-1'?'maji':'sara'],['fallback',null]])for(const mode of Object.keys(cases)){
    const m=await sample(id,file,variant,mode),label=`${id}/${variant}/${mode}`;
    for(const v of [m.slide,m.slideMax,m.heightMax,m.bob,m.head,...m.intervals])assert.ok(Number.isFinite(v),`${label}: finite gait measurements`);
    if(mode==='pivot')assert.ok(m.slideMax<.5,`${label}: planted pivot paws stay local (${m.slideMax.toFixed(2)} cm/frame)`);
    else if(mode!=='stairs')assert.ok(m.slideMax<.01,`${label}: stance slide ${m.slideMax.toFixed(2)} cm/frame`);
    if(mode!=='stairs'){
      assert.ok(m.heightMax<4.15,`${label}: level paw clearance ${m.heightMax.toFixed(2)} cm`);
      assert.ok(m.bob<.8,`${label}: body bob ${m.bob.toFixed(2)} cm p-p`);
      if(mode!=='pivot')assert.ok(m.head<7,`${label}: head pitch ${m.head.toFixed(2)} degrees p-p`);
    }
    if(mode==='slow'||mode==='fast'||mode==='trot'||mode==='curve'){
      const expected=mode==='slow'?[.7,1.2]:mode==='fast'?[.42,.8]:mode==='trot'?[.38,.7]:[.4,.9];
      for(const [i,step] of m.intervals.entries())assert.ok(step>=expected[0]&&step<=expected[1],`${label}/${LEGS[i]} step interval ${step.toFixed(3)} s`);
      assert.ok(Math.abs(m.sideMeans[0]-m.sideMeans[1])<.15,`${label}: left/right step timing differs by ${(Math.abs(m.sideMeans[0]-m.sideMeans[1])).toFixed(3)} s`);
    }
    assert.ok(m.samples>50,label);
    if(mode==='stairs'){
      assert.ok(m.gap<.25,label+' tread error '+m.gap);
      assert.ok(m.head<18,label+' pitch '+m.head);
      assert.ok(m.slide<.08,label+' slide '+m.slide);
    }else if(mode==='pivot')assert.ok(m.slide<.035,label+' turn drift '+m.slide);
    else assert.ok(m.slide<.015,label+' stance slide '+m.slide);
  }
});

test('landing: the final tread does not release the hip offset in one frame',{skip},async t=>{
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig,DOG_SCULPT}=await import('./dog_rig.js');
  const peaks=[];
  for(const id of ['狗-1','狗-2']){
    const {root,update}=makeDogRig(T,{id});
    const {GLTFLoader}=await import(pathToFileURL(path.join(path.dirname(path.dirname(modulePath)),'examples/jsm/loaders/GLTFLoader.js')).href);
    const bytes=await fs.readFile(new URL('./'+DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
    root.userData.mountSculpt(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
    assert.ok(root.userData.sculpt);
    const legs=LEGS.map(name=>root.getObjectByName(name+'-hip'));
    const previous=legs.map(leg=>leg.position.clone());
    let peak=0;
    for(let frame=0;frame<300;frame++){
      const x=frame*.5-90;
      root.position.y=Math.min(0,x*12/25-6);
      update(1/60,{state:'walk',x,y:0,speed:30,phase:frame*.09,heading:0,
        pawFloor:q=>Math.min(0,Math.floor(q/25)*12)});
      legs.forEach((leg,i)=>{
        if(x>=40&&x<=44)peak=Math.max(peak,previous[i].distanceTo(leg.position));
        previous[i].copy(leg.position);
      });
    }
    t.diagnostic(id+' hip step '+peak+' cm');
    peaks.push(peak);
  }
  assert.ok(peaks.every(step=>step<.25));
});
