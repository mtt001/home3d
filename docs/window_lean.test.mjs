import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {windowMoves,WINDOW_SPECS,windowGeometry,createSashState,createWindowLean,leanBodyPoints,leanViolations,buildSlidingWindow} from './window_lean.js';
import {createPlayPose} from './owner_play.js';
import {createAvatarGait} from './avatar_rig.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const opening=model.openings.find(o=>o.name==='客廳臨街窗');
const spec=WINDOW_SPECS['客廳臨街窗'];
const g=windowGeometry(opening,spec);

test('living window spec matches the photo: frosted left, clear right sliding ~70 cm, gap on the clear side',()=>{
  const chair=model.furniture.find(f=>f.id==='客廳-1');
  assert.equal(chair.category,'armchair');
  assert.deepEqual(spec.moveAside.map(({id,dx,dy})=>({id,dx,dy})),[{id:'客廳-1',dx:0,dy:20}]);
  assert.ok(opening,'opening in model.json');
  const [left,right]=spec.sashes;
  assert.equal(left.glass,'frost');assert.equal(right.glass,'clear');
  assert.ok(Math.abs(Math.abs(right.slide)-70)<=5);
  assert.ok(right.from<left.to,'meeting stiles overlap');
  assert.ok(g.gapTo-g.gapFrom>=60,'opening wide enough to lean through');
  assert.ok(g.upperBottom>g.lowerTop&&g.lowerTop>g.sillTop,'transom above the sashes');
  // Inside the room is +y for this north window; the owner faces out (yaw 0).
  assert.ok(Math.abs(g.yawIn)<1e-9);
  const p=g.plan(spec.lean.along,spec.lean.inset);
  assert.ok(p.y>opening.y0,'stand point inside');
});

test('sash state machine: opens to exactly openCm, eases, closes back, ignores invalid commands',()=>{
  const s=createSashState({openCm:70,speed:50});
  assert.equal(s.state,'closed');assert.equal(s.close(),'closed');
  s.open();assert.equal(s.state,'opening');
  let prev=0,steps=0;
  while(s.state==='opening'&&steps<500){const v=s.step(1/60);assert.ok(v>=prev-1e-9);prev=v;steps++;}
  assert.equal(s.state,'open');assert.equal(s.offset(),70);
  assert.ok(Math.abs(steps/60-1.4)<.05,'70 cm at 50 cm/s');
  // Ease: the first frame moves less than the linear rate.
  const e=createSashState({openCm:70,speed:50});e.open();assert.ok(e.step(1/60)<50/60);
  assert.equal(s.open(),'open');
  s.close();
  // Reverse mid-way.
  for(let i=0;i<30;i++)s.step(1/60);
  assert.equal(s.state,'closing');const mid=s.travel;assert.ok(mid>0&&mid<70);
  s.open();assert.equal(s.state,'opening');s.step(.1);assert.ok(s.travel>mid);
  s.close();for(let i=0;i<300;i++)s.step(1/60);
  assert.equal(s.state,'closed');assert.equal(s.offset(),0);
  assert.equal(s.step(-1),0,'negative dt is ignored');
});

function run(seq,until,max=60){
  const seen=[];let s;
  for(let t=0;t<max;t+=1/60){s=seq.tick(1/60);if(seen.at(-1)!==s.phase)seen.push(s.phase);if(until(s))break;}
  return {seen,s};
}

test('window lean sequence: walk, curtain, grip, slide, release, lean, look; close runs it backwards',()=>{
  const seq=createWindowLean(spec);
  assert.equal(seq.busy,false);
  assert.ok(seq.start());assert.equal(seq.start(),false,'no double start');
  let s=seq.tick(1/60);assert.equal(s.phase,'walk');assert.equal(s.walking,true);assert.equal(s.sash,0);
  seq.arrived();
  const a=run(seq,s=>s.phase==='look'&&s.eye);
  assert.deepEqual(a.seen,['curtain','reach','slide','release','lean','look']);
  s=a.s;assert.equal(s.sash,70);assert.equal(s.eye,true);assert.equal(s.lean,1);assert.equal(s.rest,1);assert.equal(s.hand,0);
  assert.equal(s.along,spec.lean.along);
  // Grip is closed for the whole slide, the sash only moves while gripped.
  const b=createWindowLean(spec);b.start();b.arrived();
  let lastSash=0;
  for(let i=0;i<600;i++){const x=b.tick(1/60);if(x.sash!==lastSash)assert.ok(x.grip>.99&&x.hand>.99,`sash moved without a grip in ${x.phase}`);lastSash=x.sash;
    // While the trunk is out, the sash is fully open.
    if(x.lean>0)assert.equal(x.sash,70);if(x.phase==='look')break;}
  // Close.
  assert.ok(seq.close());assert.equal(seq.closing,true);assert.equal(seq.close(),false);
  const c=run(seq,s=>s.phase==='leave'&&s.walking);
  assert.deepEqual(c.seen,['unlean','reachBack','slideBack','releaseBack','curtainBack','leave']);
  assert.equal(c.s.walking,true,'walks back out of the corner');
  seq.arrived();c.s=seq.tick(1/60);assert.equal(c.s.phase,'idle');
  assert.equal(c.s.sash,0);assert.equal(c.s.lean,0);assert.equal(c.s.curtain,0);assert.equal(seq.busy,false);
  // The body is back inside before the sash moves.
  const d=createWindowLean(spec);d.start();d.arrived();run(d,s=>s.phase==='look');d.close();
  for(let i=0;i<900;i++){const x=d.tick(1/60);if(x.sash<70)assert.equal(x.lean,0);if(x.phase==='leave')break;}
});

test('close during the walk or mid-slide is safe',()=>{
  const a=createWindowLean(spec);a.start();a.close();assert.equal(a.phase,'leave');a.arrived();assert.equal(a.busy,false);
  const b=createWindowLean(spec);b.start();b.arrived();
  run(b,s=>s.phase==='slide'&&s.sash>20);
  b.close();const r=run(b,s=>s.phase==='leave');
  assert.equal(r.s.sash,0);assert.ok(!r.seen.includes('lean'));
  const c=createWindowLean(spec);c.start();c.arrived();run(c,s=>s.phase==='lean');c.cancel();assert.equal(c.busy,false);assert.equal(c.tick(0).sash,0);
});

test('analytic lean: head out over the sill, inside the railing, nothing clips the frame, feet in the room',()=>{
  const seq=createWindowLean(spec);seq.start();seq.arrived();
  for(let i=0;i<1200;i++){
    const s=seq.tick(1/60);
    const pts=leanBodyPoints(g,{along:s.along,inset:s.inset},s.lean);
    assert.deepEqual(leanViolations(g,spec,pts),[],`${s.phase} lean ${s.lean.toFixed(2)}`);
    if(s.phase==='look')break;
  }
  const full=leanBodyPoints(g,spec.lean,1);
  assert.ok(full.head.inset<0,'head past the wall line (outside)');
  assert.ok(full.head.inset>-spec.railOut,'head inside the railing');
  assert.ok(full.head.h>spec.railTop,'head above the railing');
  // A body standing in front of the closed (frosted) half would clip: the checker catches it.
  const wrong=leanBodyPoints(g,{along:60,inset:spec.lean.inset},1);
  assert.ok(leanViolations(g,spec,wrong).length>0);
});

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('real owner rig leaning out: feet planted, head through the gap, hands on the sill, all inside the limits',{skip:!modulePath},async()=>{
  const T=await import(pathToFileURL(modulePath));
  const {GLTFLoader}=await import(pathToFileURL(modulePath.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')));
  const file=readFileSync(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  const model3=gltf.scene,root=new T.Group(),bones={};root.add(model3);
  const mixer=new T.AnimationMixer(model3);
  mixer.clipAction(gltf.animations.find(c=>/idle/i.test(c.name))).play();mixer.update(3.3);
  model3.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model3,true);
  const scale=170/(bounds.max.y-bounds.min.y);
  model3.scale.multiplyScalar(scale);model3.rotation.y=Math.PI;model3.position.y=-bounds.min.y*scale;
  model3.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  // Plan == world here (cx = cy = 0); yaw 0 faces out of this north window.
  root.updateMatrixWorld(true);
  const {parts}=createAvatarGait({THREE:T,model:model3,bones,root});
  const pose=createPlayPose(T,root,parts);
  const at=b=>b.getWorldPosition(new T.Vector3());
  const loc=v=>({...g.local({x:v.x,y:v.z}),h:v.y});
  const head=Object.values(bones).find(b=>/^head$/i.test(b.name));
  const sillL=new T.Vector3(),sillR=new T.Vector3();
  const set=(v,along)=>{const p=g.plan(along,g.halfT-3);v.set(p.x,g.sillTop+1,p.y);};
  let headOut=null;
  // Sample the actual sequence: lean amount and stand point together.
  const seq=createWindowLean(spec);seq.start();seq.arrived();
  const frames=[];
  for(let i=0;i<1500;i++){const s=seq.tick(1/60);if(s.phase==='lean'||s.phase==='unlean'||s.phase==='look')frames.push({lean:s.lean,along:s.along,inset:s.inset,phase:s.phase});
    if(s.phase==='look'&&frames.filter(f=>f.phase==='look').length===1)seq.close();if(s.phase==='reachBack')break;}
  assert.ok(frames.some(f=>f.phase==='unlean'));
  for(const [k,{lean,along,inset}] of frames.entries()){
    if(k%3)continue;
    const st=g.plan(along,inset);root.position.set(st.x,0,st.y);root.updateMatrixWorld(true);
    const feetHere=[parts.footL,parts.footR].map(at);
    set(sillL,along-22);set(sillR,along+22);
    pose.apply({lean,reaches:[{side:'L',target:sillL,weight:1,style:'rest'},{side:'R',target:sillR,weight:1,style:'rest'}]});
    root.updateMatrixWorld(true);
    [parts.footL,parts.footR].map(at).forEach((f,i)=>assert.ok(f.distanceTo(feetHere[i])<.01,'feet stay planted'));
    for(const f of [parts.footL,parts.footR].map(b=>loc(at(b))))assert.ok(f.inset>g.halfT+5,'feet in the room');
    const hp=at(head);
    // Head joint -> skull centre about 10 cm up the head.
    const skull=loc(hp.clone().add(new T.Vector3(0,10,0).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()))));
    const shoulders=[parts.armL,parts.armR].map(b=>loc(at(b)));
    const chest=loc(at(parts.torso));
    const pts={head:skull,headTop:{...skull,h:skull.h+7},shoulders,chest,belly:{along,inset:inset-22,h:g.sillTop},
      feet:[parts.footL,parts.footR].map(b=>loc(at(b)))};
    assert.deepEqual(leanViolations(g,spec,pts,{radius:11}),[],`lean ${lean.toFixed(2)} inset ${inset.toFixed(1)}: ${JSON.stringify(skull)}`);
    for(const b of [parts.palmL,parts.palmR]){const p=loc(at(b));assert.ok(p.h>g.sillTop-2,'hands above the sill');}
    if(lean===1&&inset===spec.lean.inset)headOut=skull;
    pose.restore();
  }
  assert.ok(headOut.inset<-2,`head leans out past the wall line (${headOut.inset.toFixed(1)})`);
  assert.ok(headOut.inset>-spec.railOut+5,'head stays inside the railing');
  assert.ok(headOut,'reached the full lean at the sill');
});

test('sliding window builder: plain meshes for the height slider, the clear sash moves along the wall only',{skip:!modulePath},async()=>{
  const T=await import(pathToFileURL(modulePath));
  const scene=new T.Group();
  const piece=(len,h,t,mat,px,py,y,ang)=>{const m=new T.Mesh(new T.BoxGeometry(len,h,t),mat);m.position.set(px,y,py);m.rotation.y=ang;scene.add(m);return m;};
  const built=buildSlidingWindow(T,{o:opening,spec,piece,ang:0});
  assert.ok(scene.children.every(m=>m.isMesh&&m.geometry.parameters.height>0));
  const sash=built.sashes.find(s=>s.spec.slide);
  const frosted=built.sashes.find(s=>s.spec.glass==='frost').parts[0].material;
  assert.ok(frosted.map.isDataTexture && frosted.opacity>.95);
  assert.ok(sash.parts[0].material.opacity<.2);
  assert.equal(sash.parts.filter(m=>m.geometry.parameters.depth===.45).length,4);
  const before=sash.parts.map(m=>m.position.clone()),pull=built.pull.position.clone();
  const fixed=built.sashes.find(s=>!s.spec.slide).parts.map(m=>m.position.clone());
  built.setSash(-70);
  sash.parts.forEach((m,i)=>{assert.ok(Math.abs(m.position.x-before[i].x+70)<1e-9);assert.equal(m.position.z,before[i].z);assert.equal(m.position.y,before[i].y);});
  built.sashes.find(s=>!s.spec.slide).parts.forEach((m,i)=>assert.ok(m.position.equals(fixed[i])));
  assert.ok(built.pull.position.x<pull.x);
  built.setSash(0);sash.parts.forEach((m,i)=>assert.ok(m.position.equals(before[i])));
});

test('window clearance is recomputed after a lock, drag, or deletion',()=>{
  const chair=model.furniture.find(f=>f.id==='客廳-1');
  const moves=(items,locked=false)=>windowMoves(items,spec,g,id=>locked&&id===chair.id);
  assert.equal(moves([chair]).get(chair.id).angle,0);
  assert.equal(moves([chair],true).size,0);
  assert.equal(moves([{...chair,x:chair.x-170}]).size,0);
  assert.equal(moves([]).size,0);
});
