import test from 'node:test';
import assert from 'node:assert/strict';
import {createCare,IDS,REACH,KNEEL} from '../docs/dog_care.js';
import {createJourney} from '../docs/world/journey.js';
import {createIndoorDogs} from '../docs/world/journey_indoor.js';
import {leaveParty} from '../docs/world/journey_leave.js';
import {entryParty} from '../docs/world/journey_entry.js';
import {gearState} from '../docs/world/journey_gear.js';
import {createRainTrip} from '../docs/world/journey_rain_trip.js';
import {createUmbrella} from '../docs/world/journey_umbrella.js';
function world({windDown=0,hour}={}){
  const poses=IDS.map((id,i)=>({id,x:760+i*80,y:420,playArrived:true,token:null,goal:null,log:[]}));
  const brain={poses,
    playPoint:p=>({x:p.x,y:p.y}),
    playMove(id,p,v,token){assert.ok(!('heading' in token),'the brain would fight the path');const d=poses.find(q=>q.id===id);d.token=token;d.goal=p;d.playArrived=false;d.log.push('go');return true;},
    playHold(id,h,state){const d=poses.find(q=>q.id===id);d.token={heading:h,state};d.state=state;d.goal=null;d.playArrived=true;d.log.push(state);return true;},
    playEnd(t){for(const d of poses)if(d.token===t||d.token?.of===t){d.token=null;d.log.push('free');}},
    ownsMove:t=>poses.some(d=>d.token===t),
    isPlaying:id=>!!poses.find(d=>d.id===id).token,
    bowlFor:id=>({point:{x:700+(id===IDS[0]?0:60),y:300},heading:0}),
  };
  // A hold after arriving keeps belonging to the same caller.
  const hold=brain.playHold;
  brain.playHold=(id,h,state)=>{const d=poses.find(q=>q.id===id),of=d.token?.care?d.token:undefined;hold(id,h,state);if(of)d.token=of;return true;};
  const owner={x:905,y:560,yaw:0};let goal=null,gesture=null;
  const fpv={get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},
    walkOwner(p){goal=p;return ()=>{goal=null;};},stopOwner(){winding=windDown;},setPlayActor(a){gesture=a?.gesture??null;},
    get workoutState(){return winding>0?{move:'rest'}:null;}};
  let resumed=0,winding=0;
  const care=createCare({fpv,brain:()=>brain,groups:new Map(),resume:()=>resumed++,hour:hour===undefined?undefined:()=>hour});
  const tick=(dt=.1)=>{
    gesture=null;   // dog_play clears it every frame before the care sets it again
    winding=Math.max(0,winding-dt);
    if(goal){Object.assign(owner,goal);goal=null;}
    for(const d of poses)if(d.goal){Object.assign(d,d.goal);d.goal=null;d.playArrived=true;}
    care.tick(dt);
  };
  return {brain,clock(h){hour=h;},care,poses,owner,tick,get gesture(){return gesture;},get resumed(){return resumed;}};
}
function play(w,limit=900){
  const seen=[];
  for(let i=0;i<limit&&w.care.active;i++){
    const s=w.care.stepId+(w.care.dog?':'+w.care.dog:'');if(seen.at(-1)!==s)seen.push(s);
    w.tick();
  }
  return seen;
}

const make=access=>createJourney({access,route:{p:[[0,0],[8,0],[8,8],[0,0]],total:30},
  toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>0,leave:{brief:false,gear:true}});
const homes=[[770,0,255],[835,0,300]];
test('rain starts and stops once and remains owed to the dogs until the next outing',()=>{
  const r=createRainTrip();
  assert.equal(r.update(true,0),false);
  assert.equal(r.update(false,1),false);
  assert.equal(r.update(true,1),true);
  assert.equal(r.update(true,1),true);
  assert.equal(r.update(false,1),false);
  assert.equal(r.update(false,0),false);
  assert.equal(r.wet,true,'a shower that ended still wets the backs');
  r.reset();assert.equal(r.wet,false);
});
for(const access of ['lift','stairs'])test(access+': complete outing and return, gear changes once and dogs stay apart',()=>{
  const j=make(access),dogs=createIndoorDogs(),changes={pack:[],cap:[]};
  let last={pack:false,cap:false},overlap=0,worst=0,where='';
  for(let t=0;t<=j.total;t+=1/30){
    const s=j.seek(t),gear=gearState(j.segments,s);
    for(const k of ['pack','cap'])if(gear[k]!==last[k])changes[k].push(gear[k]);
    last=gear;
    const free=leaveParty(j.segments,s,homes)??entryParty(j.segments,s,homes);
    const d=dogs.step({segments:j.segments,sample:s,trail:n=>j.trail(n),dt:1/30,held:free}).map(p=>p.position);
    d.forEach((p,i)=>{const q=free[i];if(q.place){p[0]+=(q.place[0]-p[0])*q.w;p[2]+=(q.place[2]-p[2])*q.w;}if(q.free) p.splice(0,3,...q.position);});
    const gap=Math.hypot(...d[0].map((v,i)=>v-d[1][i]));
    if(['stairs','lift','entry-open','entry-close'].includes(s.type)||j.segments[s.segment].act==='enter'){
      overlap=gap<48?overlap+1/30:0;
      if(overlap>worst){worst=overlap;where=s.type+' '+t.toFixed(1);}
    }else overlap=0;
  }
  assert.deepEqual(changes,{pack:[true,false],cap:[true,false]});
  assert.ok(worst<=.5,where+' overlap '+worst);
});
test('wet home care wipes each paw once, dries both backs, feeds and releases',()=>{
  const w=world(),seen=[];
  assert.equal(w.care.start('home',{wet:true,greet:true}),'');
  for(let i=0;i<1500&&w.care.active;i++){
    const key=w.care.stepId+':'+(w.care.dog??'');
    // Each paw has its own timed step even when the label is unchanged.
    w.tick();
    if(key!==seen.at(-1))seen.push(key);
  }
  assert.equal(w.care.active,false);
  assert.equal(seen.filter(s=>s.startsWith('towelBack:')).length,2);
  assert.ok(seen.indexOf('feed:')>seen.findLastIndex(s=>s.startsWith('towelBack:')),seen.join());
  assert.ok(w.poses.every(d=>!d.token));assert.equal(w.resumed,1);
  // Each dog's four paw durations form one uninterrupted block.
  assert.equal(seen.filter(s=>s.startsWith('paw:')).length,4);
});
test('cancelling care at each visible step releases both dogs and permits restart',()=>{
  const stages=['arrive','hang','greetAt','greetPet','kneelAt','take','seat','paw','turn','towelBack','put','rise','feed','drink'];
  for(const stage of stages){
    const w=world();w.care.start('home',{wet:true,greet:true});
    for(let i=0;i<1500&&w.care.active&&w.care.stepId!==stage;i++)w.tick();
    assert.equal(w.care.stepId,stage,stage);
    w.care.cancel();for(let i=0;i<30;i++)w.tick();
    assert.equal(w.gesture,null,stage);assert.ok(w.poses.every(d=>!d.token),stage);
    assert.equal(w.care.start('home',{wet:true}),'',stage);w.care.cancel();
  }
});
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('umbrella closes on stop and can reopen',{skip:!three},async()=>{
  const T=await import(three),party=new T.Group(),u=createUmbrella(T,party),hand=new T.Vector3();
  const r=createRainTrip();
  for(const rain of [true,false,true,false]){
    u.update(hand,r.update(rain,1));assert.equal(party.children[0].visible,rain);
  }
  u.update(null,false);assert.equal(party.userData.umbrella,false);u.dispose();
});
for(const access of ['lift','stairs'])test(access+': interrupt at each route stage and start again',()=>{
  const j=make(access);
  const wanted=['indoor-walk',access==='lift'?'lift':'stairs','outdoor-route','entry-open'];
  for(const type of wanted){
    const seg=j.segments.find(s=>s.type===type);
    assert.ok(seg,type);j.seek(seg.start+seg.duration*.5);j.pause();j.reset();j.play();
    assert.equal(j.sample().time,0,type);assert.equal(j.departed,false,type);
    assert.deepEqual(gearState(j.segments,j.sample()),{pack:false,cap:false},type);
    j.pause();
  }
});
test('reversed nearby dogs retain greeting, towel and visible feeding',()=>{
  const w=world();w.poses[0].x=930;w.poses[0].y=570;
  w.poses[1].x=906;w.poses[1].y=550;
  w.care.start('home',{wet:true,greet:true});
  const seen=new Set();let view=false;
  for(let i=0;i<1500&&w.care.active;i++){
    seen.add(w.care.stepId);w.tick();
    if(w.care.stepId==='feed'&&w.gesture?.view)view=true;
  }
  for(const id of ['greetAt','greetPet','paw','towelBack','feed','drink'])assert.ok(seen.has(id),id);
  assert.ok(view,'feeding must show the bowls');
});
