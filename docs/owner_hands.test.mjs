import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const file=readFileSync(new URL('./assets/owner-hand.glb',import.meta.url));
const doc=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));

test('the hand asset is one small skinned mesh with two pictures',()=>{
  assert.equal(file.readUInt32LE(0),0x46546c67);
  assert.ok(file.length<480000);
  const p=doc.meshes[0].primitives[0], names=doc.skins[0].joints.map(i=>doc.nodes[i].name);
  assert.ok(doc.accessors[p.indices].count/3<=3400);
  assert.equal(doc.images.length,2);
  assert.equal(names.length,16);
  for(const k of ['PalmR','Thumb1R','Thumb2R','fseg-r-0-a','fseg-r-3-c'])assert.ok(names.includes(k),k);
  for(const k of ['TANGENT','JOINTS_0','WEIGHTS_0','TEXCOORD_0'])assert.ok(p.attributes[k]!==undefined,k);
});

test('both hands replace the former ones, fit the sleeves and follow every activity',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs'), {sculptedHands}=await import('../tools/hands_fixture.mjs');
  const {createSim}=await import('../tools/blender/sim.mjs');
  const {THREE:T,avatar}=await load(), root=avatar.root, outfit=root.getObjectByName('outfit-baked');
  const parts=outfit.userData.parts, sleeve=parts.find(p=>p.name==='outfit-continuous-sleeve-l');
  const first=p=>Array.from(outfit.geometry.index.array.slice(p.indexStart,p.indexStart+9));
  const before={sleeve:first(sleeve),count:sleeve.indexCount,all:outfit.geometry.index.count};
  const hands=await sculptedHands(T,root);
  assert.ok(hands);
  const g=hands.mesh.geometry, n=g.attributes.position.count/2, sk=hands.mesh.skeleton;

  // Records other modules hold still point at the same triangles; nothing degenerate is left to draw.
  assert.equal(parts,outfit.userData.parts);
  assert.deepEqual(first(sleeve),before.sleeve);
  assert.equal(sleeve.indexCount,before.count);
  for(const p of parts)if(/^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-[lr]/.test(p.name))assert.equal(p.indexCount,0,p.name);
  assert.ok(outfit.geometry.index.count+g.index.count<=before.all+3*1900,'at most 1,900 more triangles');

  // The left hand mirrors the right one in palm space, except where each wrist meets its own sleeve.
  const at=(i,side)=>new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(hands.mesh.bindMatrix)
    .applyMatrix4(outfit.skeleton.boneInverses[outfit.skeleton.bones.findIndex(b=>b.name==='Palm'+side)]);
  let ring=0;
  for(let i=0;i<n;i++){
    const r=at(i,'R'), l=at(n+i,'L');
    if(r.y>.066)assert.ok(Math.abs(r.x+l.x)<2e-4&&Math.abs(r.y-l.y)<2e-4&&Math.abs(r.z-l.z)<2e-4,'mirror '+i);
    // The sleeve ends in an ellipse of 71 by 44 thousandths at .014.
    if(r.y>.0135&&r.y<.030){ring++;assert.ok(Math.abs(Math.hypot(r.x/.071,r.z/.044)-1)<.13,'wrist meets the sleeve')}
  }
  assert.ok(ring>3,'the wrist has a ring at the sleeve end');
  const w=g.attributes.skinWeight, j=g.attributes.skinIndex;
  for(let i=0;i<2*n;i++){
    let sum=0;for(let k=0;k<4;k++){sum+=w.getComponent(i,k);assert.ok(j.getComponent(i,k)<sk.bones.length)}
    assert.ok(Math.abs(sum-1)<1e-3);
  }

  const mods={ownerLife:await import('./owner_life.js'),nav:await import('./fpv_nav.js'),kitchen:await import('./kitchen_photo.js'),exercise:await import('./avatar_exercise.js')};
  const sim=createSim({THREE:T,avatar,mods,model:JSON.parse(readFileSync(new URL('./model.json',import.meta.url)))});
  const bone=name=>sk.bones.find(b=>b.name===name), tip=new T.Vector3(-.0210,.0470,-.0030);
  for(const id of ['idle','walk-fast','coffee','eat','tv','brush','vacuum','desk','give','throw','leash','pushup']){
    const act=sim.list.find(a=>a.id===id);
    const last={};
    sim.run(act,Math.min(act.seconds,8),(f,t,args)=>{
      hands.update(args.life,1/30,f===0);
      for(const s of ['r','l']){
        const a=bone('hand-thumb-'+s+'-a'), b=bone('hand-thumb-'+s+'-b'), sign=s==='l'?-1:1;
        const end=tip.clone().multiply(new T.Vector3(sign,1,1)).applyQuaternion(b.quaternion).add(b.position);
        const gap=a.position.distanceTo(b.position);
        assert.ok(Math.abs(gap-.0796)<.001,`${id} ${t} ${s} thumb stretched ${gap}`);
        assert.ok(end.y>.08&&end.y<.30&&end.z<.03&&end.z>-.20&&sign*end.x<.0&&sign*end.x>-.24,`${id} ${t.toFixed(2)} ${s} thumb tip ${end.toArray().map(v=>v.toFixed(3))}`);
        // 1 unit is 35 cm: the tip never jumps more than 4 cm in a thirtieth of a second.
        if(last[s])assert.ok(end.distanceTo(last[s])<.115,`${id} ${t.toFixed(2)} ${s} thumb jumps ${(35*end.distanceTo(last[s])).toFixed(1)} cm`);
        last[s]=end;
      }
    });
  }
});

test('what he holds touches his hands without sinking into them',{skip},async()=>{
  const {stage,touches}=await import('../tools/blender/touch.mjs'), s=await stage(), {SPOT,STAND}=await import('./kitchen_coffee.js');
  // The grinder's solid parts at the counter: width or radius, height, depth, and where they stand.
  const grinder=new s.T.Group(), [gx,,gz]=SPOT.grinder;
  for(const [w,h,d,y,z] of [[8.5,2,11,1,0],[6,20,5,12,2],[4,3,5,15,-3],[4,10,0,23,1]]){
    const m=new s.T.Mesh(d?new s.T.BoxGeometry(w,h,d):new s.T.CylinderGeometry(w,w,h),new s.T.MeshBasicMaterial());
    m.name='grinder';m.position.set(-gx,85+y,-(gz+z+30+STAND));grinder.add(m);
  }
  // The fridge at his left elbow, seen from where he stands. His hand has always brushed its side here.
  const fridge=new s.T.Mesh(new s.T.BoxGeometry(60,180,70),new s.T.MeshBasicMaterial());
  fridge.name='fridge';fridge.position.set(-49.6,90,-36.8);fridge.rotation.y=.0666;grinder.add(fridge);
  for(const [id,...times] of [['balcony',3.4,7],['water',6],['vacuum',7],['vacuum-sweep',3,5],['bowls',1.2,1.4,2,4.3,6.2,6.8,7.2,8,8.4,9.2,10.8,12]])for(const t of times){
    s.at(id,t);if(id==='bowls')s.avatar.root.add(grinder);
    // Falling powder is not held.
    for(const r of touches(s.T,s.avatar.root,s.hands).filter(r=>r.size>.6))assert.ok(r.depth<=(r.prop==='fridge'?1.2:.2),`${id} ${t} s: ${r.hand} hand ${r.depth} cm into ${r.prop}`);
    // The jar stays in the left hand all the way, also while he stirs the second bowl.
    if(id==='bowls')assert.ok(touches(s.T,s.avatar.root,s.hands).some(r=>r.hand==='L'&&/powder-jar/.test(r.prop)&&r.gap<=.3),`${t} s: the jar has left his hand`);
  }
  // Carried in one hand, the vacuum leaves the other hanging loosely curled.
  s.at('vacuum',7);
  const joint=s.avatar.root.getObjectByName('fseg-l-1-b');
  assert.ok(-2*Math.atan2(joint.quaternion.x,joint.quaternion.w)>.25,'the free hand is not flat');
});

test('the first-person arm view shows whole hands, thumbs included',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs'), {sculptedHands}=await import('../tools/hands_fixture.mjs');
  const {fetchArms}=await import('./walk3d/fetch_view.js');
  const {THREE:T,avatar}=await load(), root=avatar.root, view=fetchArms(T,root);
  // They may arrive after the view was made.
  const hands=await sculptedHands(T,root), all=hands.mesh.geometry.index.count;
  root.userData.sculptedHands=hands.mesh;
  for(const curb of [false,true])view(true,()=>{
    const g=hands.mesh.geometry, alpha=g.attributes.color;
    assert.ok(hands.mesh.visible);
    assert.equal(g.index.count,all,'every triangle of the hands');
    if(!curb)for(let i=0;i<alpha.count;i++)assert.ok(alpha.getW(i)>.9,'vertex '+i+' fades');
  },curb);
  assert.equal(hands.mesh.geometry.attributes.color,undefined,'and leaves the hands as they were');
});
