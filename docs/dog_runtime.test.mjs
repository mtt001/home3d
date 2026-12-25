import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {updateDogRuntime,adoptDogRuntime} from './dog_runtime.js';
import {makeDogBrain} from './dog_brain.js';
function setup(){
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const dogs=m.furniture.filter(f=>f.category==='dog'),obs=m.furniture.filter(f=>f.category!=='dog');
 const runtime=updateDogRuntime(m,null,[],dogs,obs);
 return {m,dogs,obs,...runtime};
}
test('layout drag, nudge and rotation reach the live brain',()=>{
 const s=setup();const d=s.dogs[0];d.x+=30;d.y+=20;d.angle+=.5;
 // Use the original live objects for an ordinary UI refresh.
 const q=updateDogRuntime(s.m,s.brain,s.dogs.length?s.brain.getDogItems():[],s.dogs,s.obs);
 const live=q.brain.getDogItems()[0];
 assert.equal(live.x,d.x);assert.equal(live.y,d.y);assert.equal(live.angle,d.angle);
});
test('stopped to active starts at edited layout and hidden dogs stay hidden',()=>{
 const s=setup();s.dogs[0].x+=20;
 const r=updateDogRuntime(s.m,null,[],s.dogs,s.obs);
 assert.equal(r.brain.getDogItems()[0].x,s.dogs[0].x);
 s.dogs[0].visible=false;
 const q=updateDogRuntime(s.m,r.brain,r.dogs,s.dogs,s.obs);
 assert.equal(q.dogs[0].visible,false);
 assert.equal(q.brain.update(.1)[0].sofa,null);
});
test('returning travel adopts live positions before first furniture refresh',()=>{
 const s=setup(),travel=makeDogBrain(s.m,s.obs.concat(s.dogs.map(d=>({...d,x:900,y:567}))));
 const live=adoptDogRuntime(travel,s.dogs),before=live.map(d=>[d.x,d.y]);
 const r=updateDogRuntime(s.m,travel,live,s.dogs,s.obs);
 assert.deepEqual(r.dogs.map(d=>[d.x,d.y]),before);
});

test('called descent completes sooner than an ordinary descent',async()=>{
 const {beginVisit,sofaSeats,visitPose}=await import('./dog_sofa.js');
 const s=setup(),slot=sofaSeats(s.m.furniture.find(f=>f.id==='客廳-2'),s.m.version)[0];
 const duration=fast=>{
   const v=beginVisit(slot,slot.approach,()=>.5,false,null);
   Object.assign(v,{phase:'sleep',age:0,leaving:true,userExit:fast});
   let frames=0;while(visitPose(v,1/60,false,false)&&frames<200)frames++;
   return frames/60;
 };
 const normal=duration(false),called=duration(true);
 console.log({normal,called});
 assert.ok(called<normal&&called<=1.1);
});

test('unrelated layout refresh retains an active user ticket and route',()=>{
 const s=setup(),d=s.dogs[0],token={user:true};
 const goal=s.brain.playPoint({x:d.x+30,y:d.y});
 assert.ok(goal&&s.brain.playMove(d.id,goal,80,token));
 const chair=s.obs.find(f=>f.category==='chair'||f.category==='armchair');chair.visible=false;
 const r=updateDogRuntime(s.m,s.brain,s.dogs.map(d=>s.brain.getDogItems().find(x=>x.id===d.id)),s.dogs,s.obs);
 assert.ok(r.brain.ownsMove(token));assert.ok(r.brain.isPlaying(d.id));
});
test('hidden guided dog cannot block another sofa request',()=>{
 const s=setup();s.brain.setLivingRoom({hour:14,life:true});
 const [a,b]=s.dogs;
 s.brain.setGuideRoute(a.id,[{x:a.x,y:a.y},{x:a.x+30,y:a.y}]);
 a.visible=false;
 updateDogRuntime(s.m,s.brain,s.brain.getDogItems(),s.dogs,s.obs);
 assert.ok(s.brain.requestSofa(b.id));
 assert.equal(s.brain.guiding,false);
});
