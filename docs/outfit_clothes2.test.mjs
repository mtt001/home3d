import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as readSource} from 'node:fs';
import {workoutHolds,createClothingGate,createDresser,createOutfitChoice,journeyOutfit,softCut} from './outfit_choice.js';
import {outfitMotion} from './outfit_motion.js';

test('moving requests wait from the request time, warn once, and release on rest or timeout',()=>{
  const messages=[],gate=createClothingGate(m=>messages.push(m));
  const args={manual:true,wanted:'jacket',worn:'apron',moving:true,pose:{id:'brew',weight:1},now:12000};
  assert.equal(gate(args),false);
  assert.equal(gate({...args,now:16999}),false);
  assert.equal(gate({...args,now:17000}),true);
  assert.deepEqual(messages,['等他做完這個動作就換']);
  assert.equal(gate({...args,wanted:'home',now:18000,moving:false,pose:null}),true);
  assert.equal(gate({...args,wanted:'sleep',now:19000,moving:false,pose:{id:'tv',weight:1}}),true);
  assert.equal(gate({...args,manual:false,moving:false}),false);
  assert.equal(gate({...args,manual:false,moving:false,pose:{id:'brew',weight:1,t:.2}}),true);
});

test('a superseded cut cannot wear the stale choice',()=>{
  const swaps=[],w={worn:'day',wear(k){this.worn=k;}},dress=createDresser(w,fn=>swaps.push(fn));
  dress('sleep',true,'rest',true);
  dress('home',false,'rest',true);
  swaps.shift()();
  assert.equal(w.worn,'day');
  dress('home',true,'rest',false);
  assert.equal(w.worn,'home');
});

test('the soft cut darkens for 150 ms and returns over 250 ms',async()=>{
  let frames,options,swapped=false;
  const canvas={animate(f,o){frames=f;options=o;}};
  assert.equal(softCut(()=>{swapped=true;},canvas),400);
  assert.equal(swapped,false);
  assert.equal(options.duration,400);
  assert.equal(frames[1].offset,.375);
  await new Promise(r=>setTimeout(r,180));
  assert.equal(swapped,true);
});

test('the journey dresses before departure and follows the return and scrub position',()=>{
  const choice=createOutfitChoice(()=>({getItem:()=>null,setItem(){}}));
  const segments=[{act:'open'},{type:'indoor-walk'},{type:'outdoor-route'},{leaveHome:true}];
  assert.equal(journeyOutfit(segments,{segment:0,t:0},choice),'jacket');
  assert.equal(journeyOutfit(segments,{segment:1,t:.4},choice),'jacket');
  assert.equal(journeyOutfit(segments,{segment:2,t:.8},choice),'jacket');
  assert.equal(journeyOutfit(segments,{segment:3,t:1},choice),choice.wanted({outdoors:false}));
  assert.equal(journeyOutfit(segments,{segment:3,t:.94},choice),'jacket');
  assert.equal(journeyOutfit(segments,{segment:0,t:0,reversed:true,time:0},choice),choice.wanted({outdoors:false}));
  choice.pick('home');
  assert.equal(journeyOutfit(segments,{segment:2,t:.8},choice),'home');
});

test('the wardrobe turn belongs to a standing rest and never to a seated pick',()=>{
  const motion=outfitMotion(),args={safe:true,rest:true,wanted:'home',worn:'day',
    point:{x:0,y:0},furniture:[{category:'wardrobe',x:100,y:0}]};
  assert.equal(motion(.1,{...args,rest:false}).turn,0);
  assert.ok(motion(.1,args).turn>0);
  assert.equal(motion(.1,{...args,rest:false}).turn,0);
  assert.equal(motion(.1,{...args,safe:false}).ready,false);
});

test('the apron is one visible skinned draw with normalized weights and a continuous hem',
  {skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {makeWardrobe,LOOKS}=await import('./outfit_variants.js');
  const {avatar}=await load();
  avatar.update({x:0,z:0,visible:true,dt:1/30});
  const root=avatar.root,apron=root.getObjectByName('outfit-apron'),w=makeWardrobe(root);
  const stats=()=>{let draws=0,triangles=0;root.traverseVisible(o=>{if(o.isMesh){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});return {draws,triangles};};
  const day=stats();
  assert.equal(apron.visible,false);
  const times=[],figures=[];
  for(const look of ['home','jacket','apron','christmas','sport','sleep','day']){
    const start=performance.now();w.wear(look);times.push([look,performance.now()-start]);
    const {draws,triangles}=stats();
    figures.push([look,triangles,draws]);
    assert.ok(draws<=day.draws+(look==='apron'?1:0),look+' draws');
    assert.ok(triangles<=27000,look+' triangles '+triangles);
    assert.equal(apron.visible,look==='apron');
  }
  const weights=apron.geometry.attributes.skinWeight,p=apron.geometry.attributes.position;
  let bottom=Infinity;
  for(let i=0;i<p.count;i++){
    bottom=Math.min(bottom,p.getY(i));
    assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<1e-5);
  }
  assert.ok(bottom< -1.3);
  console.log('Figure',day,'per look [name, triangles, draws]',figures,'change ms',times.map(([k,t])=>[k,+t.toFixed(2)]));
});

test('sport clothes go on when the workout starts; others wait until it ends',()=>{
  for(const phase of ['walking','aligning','on'])assert.equal(workoutHolds('sport',phase,false),false,phase);
  assert.equal(workoutHolds('sport','off',true),false);
  assert.equal(workoutHolds('day','on',false),true);
  assert.equal(workoutHolds('day','off',true),true);
  assert.equal(workoutHolds('day','off',false),false);
  // The page's own rule must be this one.
  assert.match(readSource(new URL('./fpv.js',import.meta.url),'utf8'),/bodyMoving=[^;]*workoutHolds\(wantedOutfit,workout\.phase,/);
});
