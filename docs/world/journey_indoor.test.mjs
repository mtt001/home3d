import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {createIndoorDogs,narrowAmount,MIN_GAP} from './journey_indoor.js';
import {resolveCore} from '../building_core.js';
import {treadFootY} from './journey_stairs.js';
import {createCoreNav} from '../world_core_nav.js';
const cfg=resolveCore(JSON.parse(readFileSync(new URL('../model.json',import.meta.url))).buildingCore);
const nav=createCoreNav(cfg);
const open={floor:-1,height:0,open:1,moving:false,entryOpen:true,lobbyOpen:true,gateOpen:true};
const make=access=>createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
const dist2=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);

// Walk the indoor part of the journey (before the outdoor route) at 30 fps.
function sampleAll(access,visit,{until='outdoor-route'}={}){
  const j=make(access),stop=j.segments.find(s=>s.type===until).start,dt=1/30;
  let prev=null;const placer=createIndoorDogs({plan:nav.plan});
  for(let t=0;t<stop;t+=dt){
    const s=j.seek(t),dogs=placer.step({segments:j.segments,sample:s,trail:j.trail,dt});
    visit({s,dogs,prev,dt,j});prev=dogs.map(d=>[...d.position]);
  }
}
for(const access of ['lift','stairs']){
  test(`${access}: dogs never overlap each other or the owner indoors`,()=>{
    let min=Infinity,frames=0;
    sampleAll(access,({s,dogs})=>{
      frames++;
      const [a,b]=dogs.map(d=>d.position);
      min=Math.min(min,dist2(a,b),dist2(a,s.position),dist2(b,s.position));
      assert.ok(dogs.every(d=>d.position.every(Number.isFinite)));
    });
    assert.ok(frames>500);
    assert.ok(min>=45,`min gap ${min.toFixed(1)} cm`);
  });
  test(`${access}: dogs move smoothly (no teleport) and stay with the owner`,()=>{
    let worst=0,far=0;
    sampleAll(access,({s,dogs,prev,dt})=>{
      if(prev)dogs.forEach((d,i)=>{worst=Math.max(worst,Math.hypot(...d.position.map((v,k)=>v-prev[i][k]))/dt);});
      dogs.forEach(d=>{far=Math.max(far,dist2(d.position,s.position));});
    });
    assert.ok(worst<430,`dog speed ${worst.toFixed(0)} cm/s`);
    assert.ok(far<200,`leash length ${far.toFixed(0)} cm`);
  });
}
test('stairs: single file, each dog stands on the stair surface',()=>{
  let onStairs=0,worst=0,mixed=0;
  sampleAll('stairs',({s,dogs})=>{
    if(s.type!=='stairs')return;
    onStairs++;
    dogs.forEach(d=>{
      const [x,y,z]=d.position;
      // Same height lookup the walking navigation uses (ramp over the flight).
      const hs=nav.plan.surfaces.filter(q=>x>=q.x0&&x<=q.x1&&z>=q.z0&&z<=q.z1).map(q=>q.height(x,z));
      // The real flights (journey_stairs.js) are the authority; the plan's upper flights end one tread short.
      const real=treadFootY(x,z,y,60);if(real!==null)hs.splice(0,hs.length,real);
      if(!hs.length){mixed++;return;}
      worst=Math.max(worst,Math.min(...hs.map(h=>Math.abs(h-y))));
    });
    assert.ok(Math.abs(dogs[0].narrow-1)<1e-9);
  });
  assert.ok(onStairs>100);
  assert.ok(worst<=12,`worst stair height error ${worst.toFixed(1)} cm`);
  assert.ok(mixed<onStairs*.05,`${mixed} dog samples off the stair surface`);
});
test('stairs: dogs stay out of the stairwell walls',()=>{
  sampleAll('stairs',({s,dogs})=>{
    if(s.type!=='stairs')return;
    for(const d of dogs){
      assert.ok(nav.free(d.position[0],d.position[2],d.position[1],open),`dog in wall at ${d.position.map(Math.round)}`);
    }
  });
});
test('lift: in the car the owner faces the door and the dogs sit left and right at the feet',()=>{
  let seen=0;
  sampleAll('lift',({s,dogs})=>{
    if(s.type!=='lift')return;
    seen++;
    const [a,b]=dogs.map(d=>d.position);
    assert.ok(a[2]<s.position[2]&&b[2]>s.position[2],'one dog each side');
    assert.ok(a[0]>=s.position[0]&&b[0]>=s.position[0],'beside and just behind the owner, visible from the rear camera');
    assert.ok(Math.abs(a[1]-s.position[1])<10&&Math.abs(b[1]-s.position[1])<10,'riding with the car');
    for(const d of dogs)assert.ok(d.position[0]>1190&&d.position[0]<1297&&d.position[2]>295&&d.position[2]<389,'inside the car walls');
  });
  assert.ok(seen>100);
});
test('doors and corridors are single file, open rooms side by side',()=>{
  const j=make('lift');
  const placer=createIndoorDogs({plan:nav.plan});
  const at=t=>{const s=j.seek(t);return placer.step({segments:j.segments,sample:s,trail:j.trail});};
  assert.equal(narrowAmount(740,0,350,'indoor-walk'),0);           // living room
  assert.equal(narrowAmount(953,0,602,'indoor-walk'),1);           // 玄關 door
  assert.equal(narrowAmount(995,-1020,-100,'indoor-walk'),1);      // 1F 門廳
  assert.equal(narrowAmount(450,-1065,-850,'courtyard'),0);        // courtyard
  const first=at(1.0)[0].narrow;assert.ok(first<.2);
});
test('follow camera stays inside the tower lobby and frames the lift door',async()=>{
 const {clampTowerCamera,liftLobbyCamera,CAMERA_BOXES}=await import('./journey_indoor.js');
 // 1F: camera 3.6 m behind an owner walking west out of the car would sit outside the east wall.
 const {setLiftDoors}=await import('./journey_view.js');
 setLiftDoors({floor:0,open:1}); // the car has just opened its 1F doors for the owner walking out
 const out=clampTowerCamera({target:[1140,-945,342],camera:[1500,-770,342]},[1140,-1020,342]);
 setLiftDoors(null);
 assert.ok(out.camera[0]<=1325&&out.camera[0]>1140);
 // 4F: behind the owner heading north the camera would leave the tower to the south.
 const s=clampTowerCamera({target:[1064,75,508],camera:[1037,250,867]},[1064,0,508]);
 assert.ok(s.camera[2]<=690&&s.camera[2]>508);
 // Outside the tower boxes nothing changes.
 const v={target:[300,75,300],camera:[100,250,100]};
 assert.equal(clampTowerCamera(v,[300,0,300]),v);
 const lobby=liftLobbyCamera({target:[1080,75,342],camera:[0,0,0]},[1080,-1020,342],'lift-call');
 assert.ok(lobby.camera[0]>=CAMERA_BOXES[1].x0&&lobby.camera[0]<1157);
 assert.equal(liftLobbyCamera(v,[300,0,300],'lift-call'),v);
});
test('lift ride (out and home): owner and both dogs stay inside the car and ride up/down with it',()=>{
 const j=make('lift'),dt=1/30,placer=createIndoorDogs({plan:nav.plan});
 const rides=j.segments.filter(s=>s.type==='lift');
 assert.equal(rides.length,2);
 const seen=[0,0];
 for(let t=0;t<j.total;t+=dt){
  const s=j.seek(t),dogs=placer.step({segments:j.segments,sample:s,trail:j.trail,dt});
  if(s.type!=='lift')continue;
  const k=rides.findIndex(r=>r.start<=s.time&&s.time<r.start+r.duration);
  seen[k]++;
  const car=[...rides[k].points[0]],end=rides[k].points.at(-1);
  // Car y is the owner's y (the car moves with him); it runs 4F->1F on the way out and 1F->4F home.
  assert.ok(Math.abs(s.position[1]-(car[1]+(end[1]-car[1])*s.t))<1e-6,'owner y tracks the car');
  for(const p of [s.position,...dogs.map(d=>d.position)]){
   assert.ok(p[0]>1177&&p[0]<1317&&p[2]>288&&p[2]<396,'inside the car x/z bounds');
   assert.ok(Math.abs(p[1]-s.position[1])<10,'riding at the car height');
  }
  if(k===1)assert.ok(end[1]>car[1],'the way home goes up');
 }
 assert.ok(seen[0]>100&&seen[1]>100);
});
test('rear cabin camera is inside the car and looks at the door',async()=>{
 const {journeyCamera}=await import('./journey_view.js');
 for(const y of [-1020,-600,-300,0]){
  const v=journeyCamera([1247,y,342],Math.PI,'follow','lift');
  assert.ok(v.camera[0]>1177&&v.camera[0]<1317&&v.camera[2]>288&&v.camera[2]<396,'camera inside car');
  assert.ok(v.target[0]<1200&&Math.abs(v.target[2]-342)<20,'looks at the door');
 }
});

test('return guard stop clears the south gate leaf for both dogs',async()=>{
  const {guardStopCamera,segmentBlocked}=await import('./journey_view.js');
  const {groundColliders}=await import('./journey_colliders.js');
  const leaf=groundColliders().filter(c=>c.name==='gate leaf open S');
  const camera=[-4,-855,-913],guard=[235,-1065,-1140],dog=[264,-1049,-1001];
  assert.ok(segmentBlocked(camera,dog,0,leaf));
  const raised=guardStopCamera(camera,guard);
  assert.ok(!segmentBlocked(raised,dog,0,leaf));
  assert.equal(guardStopCamera(camera,[900,-1065,-200]),camera);
});
test('stairs: the two dogs are a dog apart, not nose in tail, on flights and landings',()=>{
  let n=0,close=0;
  sampleAll('stairs',({s,dogs})=>{
    if(s.type!=='stairs')return;
    n++;
    const [a,b]=dogs.map(d=>d.position);
    if(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<60)close++;
  });
  assert.ok(n>100);
  // 38 % of them before; what is left is the tight corners.
  assert.ok(close<n*.1,`dogs closer than 60 cm in ${close} of ${n} stair frames`);
});
