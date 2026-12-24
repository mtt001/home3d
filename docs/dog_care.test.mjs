import test from 'node:test';
import assert from 'node:assert/strict';
import {createCare,plan,timings,IDS,REACH,KNEEL,QUIET_CARE} from './dog_care.js';
import {parse} from './nl_grammar.js';
import {intent} from './voice_intent.js';

// A dog that walks straight to where she is sent, and an owner that does the same.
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

test('coming home: hang up, one dog after the other, things back, then drink',()=>{
  const ids=plan('home',IDS,false).map(s=>s.id+(s.dog?':'+s.dog:''));
  assert.deepEqual(ids.slice(0,4),['arrive','hang','kneelAt','take']);
  assert.deepEqual(ids.slice(-3),['put','rise','drink']);
  assert.ok(ids.lastIndexOf('paw:狗-1')<ids.indexOf('paw:狗-2'));
  assert.equal(ids.filter(s=>s==='paw:狗-1').length,4);
  assert.ok(!ids.some(s=>s.startsWith('towelBack')));
});

test('after rain it takes longer and the back is towelled; hind paws are always shorter',()=>{
  assert.ok(timings(true).front>timings(false).front&&timings(true).hind>timings(false).hind);
  for(const wet of [true,false])assert.ok(timings(wet).hind<timings(wet).front);
  assert.equal(plan('home',IDS,true).filter(s=>s.id==='towelBack').length,2);
});

test('a whole scene ends by itself inside 40 s, frees the dogs and resumes',()=>{
  for(const wet of [false,true]){
    const w=world();
    assert.equal(w.care.start('home',{wet}),'');
    const seen=play(w);
    assert.ok(!w.care.active);
    assert.equal(seen.at(-1),'drink');
    assert.ok(w.care.elapsed<40,'took '+w.care.elapsed);
    assert.ok(w.poses.every(d=>!d.token&&d.log.includes('drink')));
    assert.equal(w.resumed,1);
  }
});

test('the waiting dog stays clear of the one in front of him',()=>{
  const w=world();w.care.start('wipe',{});
  for(let i=0;i<600&&w.care.active;i++){
    w.tick();
    if(['paw','brush','towelBack'].includes(w.care.stepId)){
      const [a,b]=w.poses;
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>55,w.care.stepId);
      const near=w.poses.find(d=>d.id===w.care.dog);
      assert.ok(Math.abs(w.owner.y-near.y-REACH)<1&&Math.abs(w.owner.x-near.x)<20,'the one being looked after is within reach');
    }
  }
});

test('cancel half way lets the dogs go and he straightens; a step away cancels too',()=>{
  for(const how of ['cancel','walk']){
    const w=world();w.care.start('brush',{dogs:['狗-2']});
    while(w.care.stepId!=='brush')w.tick();
    if(how==='cancel')w.care.cancel();else{w.owner.x+=20;w.tick();}
    assert.ok(!w.care.active);
    assert.ok(w.poses.every(d=>!d.token));
    for(let i=0;i<20;i++)w.tick();
    assert.equal(w.gesture,null);
    assert.equal(w.resumed,0);
  }
});

test('skip finishes at once and goes back to normal life',()=>{
  const w=world();w.care.start('home',{});
  w.tick();w.care.skip();
  assert.ok(!w.care.active);assert.equal(w.resumed,1);
});

test('typed and spoken words',()=>{
  const one=text=>parse(text).steps.map(s=>[s.kind,s.dog]);
  assert.deepEqual(one('梳毛'),[['groom',2]]);
  assert.deepEqual(one('幫莎拉梳毛'),[['groom',1]]);
  assert.deepEqual(one('幫瑪吉擦腳'),[['wipe',0]]);
  assert.deepEqual(one('擦腳'),[['wipe',2]]);
  assert.deepEqual(one('兩隻狗梳毛'),[['groom',2]]);
  assert.deepEqual(one('幫瑪吉洗澡'),[['bath',0]]);
  assert.deepEqual(one('幫莎拉洗個澡'),[['bath',1]]);
  assert.deepEqual(one('莎拉吹乾'),[['dry',1]]);
  assert.deepEqual(one('幫瑪吉吹毛'),[['dry',0]]);
  assert.equal(intent('幫莎拉梳一梳毛').say,'莎拉梳毛');
  assert.equal(intent('瑪吉的腳擦一擦').say,'瑪吉擦腳');
});

test('he finishes a workout before going to the dogs, and says why when he cannot',()=>{
  // Stopping 太極 leaves him winding down for a few seconds: that is not a reason to call the care off.
  const ticket=()=>({state:'running',progress(){},done(){this.state='done';},cancel(){this.state='cancel';},fail(why){this.state='fail';this.detail=why;}});
  for(const windDown of [6,60]){
    const w=world({windDown}),t=ticket();
    w.care.start('wipe',{dogs:['狗-1'],ticket:t});
    for(let i=0;i<40;i++)w.tick();
    assert.ok(w.care.active);assert.equal(w.care.stepId,'ready');assert.equal(t.state,'running');
    play(w);
    assert.equal(t.state,windDown<25?'done':'fail',t.detail);
    if(windDown>25)assert.match(t.detail,/運動收操/);
  }
});

// Real brain: the 喝水 that closes care is not a meal (audit finding 8).
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
test('drinking after care in a meal window does not use up the meal',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(m,m.furniture.map(f=>({...f})));brain.setLivingRoom({hour:7});
  brain.setRoutine(new Date('2026-12-24T07:10:00+08:00'));
  brain.update(.1);
  const owner={...KNEEL,yaw:0};let goal=null;
  const fpv={get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},walkOwner(p){goal=p;return ()=>{goal=null;};},
    stopOwner(){},setPlayActor(){}};
  const care=createCare({fpv,brain:()=>brain,groups:new Map()});
  assert.equal(care.start('home',{resume:false}),'');
  const drank=new Set();
  for(let i=0;i<1500&&care.active;i++){
    brain.update(.1);if(goal){Object.assign(owner,goal);goal=null;}care.tick(.1);
    if(care.stepId==='drink')for(const d of brain.poses)if(d.state==='eat')drank.add(d.id);
  }
  assert.ok(!care.active&&drank.size,'they never got to the bowls');
  // Away from the bowls and let go: a dog still owed her meal turns straight back for it.
  brain.setRoutine(new Date('2026-12-24T07:12:00+08:00'));
  IDS.forEach((id,i)=>assert.ok(brain.playMove(id,{x:760+i*70,y:250},120,{})));
  for(let i=0;i<300&&!brain.poses.every(d=>d.playArrived);i++)brain.update(.1);
  brain.playEnd();
  const fed=new Set();
  for(let i=0;i<250;i++){brain.update(.1);for(const d of brain.poses)if(d.state==='eat')fed.add(d.id);}
  assert.deepEqual([...fed].sort(),IDS,'a dog was counted as fed by drinking');
});

test('梳毛 and 擦腳 wait for morning; the wipe after a late walk is still done',()=>{
  for(const kind of ['brush','wipe']){
    for(const hour of [21,23,5]){
      const w=world({hour});
      assert.equal(w.care.start(kind),QUIET_CARE,kind+' at '+hour);assert.ok(!w.care.active);
    }
    // 21:00 passes in the middle of it.
    const w=world({hour:20});
    assert.equal(w.care.start(kind),'');
    for(let i=0;i<60;i++)w.tick();
    assert.ok(w.care.active);w.clock(21);w.tick();
    assert.ok(!w.care.active,kind+' went on past 21:00');
    for(const d of w.poses)assert.equal(d.token,null);
  }
  const home=world({hour:22});
  assert.equal(home.care.start('home'),'');
  assert.ok(play(home,1500).some(s=>s.startsWith('paw:')));
});

test('略過照護 shows for a bath too and skips it',()=>{
  const src=readFileSync(new URL('./dog_care.js',import.meta.url),'utf8');
  assert.match(src,/button\.onclick=\(\)=>\{care\.skip\(\);wash\.bath\.skip\(\);\}/);
  assert.match(src,/button\.hidden=!any\.active/);
});

test('略過照護 sits above the mic on touch screens and stays put elsewhere',()=>{
  const src=readFileSync(new URL('./dog_care.js',import.meta.url),'utf8');
  assert.match(src,/\.care-skip\{position:absolute;right:14px;bottom:96px/);
  assert.match(src,/html\.as-touch \.care-skip\{bottom:116px\}@media\(any-pointer:coarse\)\{\.care-skip\{bottom:116px\}\}/);
  assert.match(src,/\.care-skip\[hidden\]\{display:none\}/);
});

function greetWorld(options){
  const w=world(options),events=[];
  const brain=w.brain;
  brain.playTrick=(id,kind,more)=>{events.push('hop '+id+' '+more?.leap);const d=w.poses.find(q=>q.id===id);d.token={trick:'spin'};d.playArrived=true;};
  brain.playGreet=(id,focus,act)=>{events.push('wag '+id);if(act)events.push(act+' '+id);};
  brain.playRelease=(id)=>{const d=w.poses.find(q=>q.id===id);d.token=null;d.log.push('free');};
  return {w,events};
}

test('welcome: both run to him, 瑪吉 first and jumping, 莎拉 a moment later, then he pets one after the other',()=>{
  const {w,events}=greetWorld({hour:12});
  let barks=0;const saved=globalThis.dispatchEvent;globalThis.dispatchEvent=()=>{barks++;return true;};
  try{
    assert.equal(w.care.start('greet',{}),'');
    const sent={},seen=[];
    for(let i=0;i<900&&w.care.active;i++){
      const s=w.care.stepId+(w.care.dog?':'+w.care.dog:'');if(seen.at(-1)!==s)seen.push(s);
      w.tick();
      for(const d of w.poses)if(d.log.includes('go'))sent[d.id]??=i;
    }
    assert.ok(sent[IDS[1]]-sent[IDS[0]]>=7,'莎拉 sets off later: '+JSON.stringify(sent));
    assert.deepEqual(seen.filter(s=>s.startsWith('greetPet')),['greetPet:狗-1','greetPet:狗-2']);
    assert.deepEqual(events.filter(e=>e.startsWith('hop')),['hop 狗-1 14']);
    assert.ok(events.includes('wag 狗-1')&&events.includes('wag 狗-2'));
    assert.ok(!w.care.active&&w.poses.every(d=>!d.token),'both are let go');
    assert.equal(w.resumed,1);
    assert.equal(barks,0);
  }finally{globalThis.dispatchEvent=saved;}
});

test('welcome at night: no jumping and no sound, and it still happens',()=>{
  const {w,events}=greetWorld({hour:23});
  assert.equal(w.care.start('greet',{}),'');
  const seen=play(w);
  assert.ok(seen.includes('greetPet:狗-2')&&!w.care.active);
  assert.ok(!events.some(e=>e.startsWith('hop')));
});

test('home from a walk they shake off and look up, he pets both, then the towel',()=>{
  const {w,events}=greetWorld({hour:12});
  w.care.start('home',{greet:true});
  const ids=play(w,1400).map(s=>s.split(':')[0]);
  assert.ok(ids.indexOf('hang')<ids.indexOf('greetAt')&&ids.indexOf('greetPet')<ids.indexOf('take'),ids.join());
  assert.equal(ids.at(-1),'drink');
  assert.ok(ids.includes('shake')&&!ids.includes('hop'));
  for(const id of IDS)assert.ok(events.includes('shake '+id)&&events.includes('gaze '+id),id);
  assert.equal(ids.filter(s=>s==='greetPet').length,2);
});
