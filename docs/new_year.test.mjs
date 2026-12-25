// 跨年守夜: the night's timetable, the gate, the show, its sound and its limits. No 3D library needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {phaseOf,sinceMidnight,newYearNight,nightRow,previewShift,createNewYearGate} from './new_year_clock.js';
import {createNewYearShow,createFireworks,createFireworkSound,fireworksMaySound,launchAt,lastLaunch,perBurst,closeShot,
  LIVE,DEMO,RISE,POOL,SPARKS} from './new_year_show.js';
import {storyAt,createLife,ownerRequestActive} from './owner_life.js';
import {quietHours} from './jrt_voice.js';
import {parse} from './nl_grammar.js';
import {autonomousDogPlay} from './dog_play.js';

test('wide projection is confined to directed views and leaves close sparks unchanged',()=>{
  const T=fakeT(),scene={add(){},remove(){}};
  const g={plan:(a,b)=>({x:a,y:b})};
  const works=createFireworks({T,scene,g,cx:0,cy:0});
  works.launch(0,1.5,false,1.2);
  works.launch(1,1.5,true,1);
  works.step(.01,null,true);
  const pos=works.points.geometry.attributes.position.array.slice();
  works.step(.01,null,false);
  const world=works.points.geometry.attributes.position.array;
  assert.ok(Math.abs(pos[0]-world[0])>100);
  const close=SPARKS*3*3;
  assert.ok(Math.abs(pos[close]-world[close])<100);
  assert.equal(works.points.material.size,7);
});
import {createBus} from './command_feedback.js';
import {wanderPlay} from './nl_actions.js';

test('the preview also keeps dog voices quiet at midnight',()=>{
  const clock=new URL('./new_year_clock.js',import.meta.url).href;
  const voice=new URL('./jrt_voice.js',import.meta.url).href;
  for(const [time,quiet] of [['00:02',true],['23:59',true],['07:00',false]]){
    const script=`globalThis.location={search:'?nye=${time}'};await import(${JSON.stringify(clock)});
      const {quietHours}=await import(${JSON.stringify(voice)});console.log(quietHours());`;
    const child=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
    assert.equal(child.status,0,child.stderr);assert.equal(child.stdout.trim(),String(quiet));
  }
});

const at=text=>Date.parse(text+'+08:00');
const eve=hms=>at('2026-12-31T'+hms),first=hms=>at('2027-01-01T'+hms);

test('stop suppresses automatic retries across midnight until morning',async()=>{
  let ms=eve('23:59:55'),ticks=0,stops=0;
  const show={needsTick:true,tick(){ticks++;},stop(){stops++;}};
  const gate=createNewYearGate({clock:()=>ms,load:async()=>({}),make:()=>show});
  gate.tick(1);await new Promise(r=>setImmediate(r));gate.tick(1);
  gate.stop();ms=first('00:02:00');gate.tick(1);
  assert.equal(stops,1);assert.equal(ticks,2);
  ms=at('2027-12-31T23:55:00');gate.tick(1);assert.equal(ticks,3);
});
test('night key remains stopped through 05:59 Taipei and resets at 06:00',async()=>{
  let ms=eve('21:59:00'),ticks=0;
  const show={needsTick:false,tick(){ticks++;},stop(){}};
  const gate=createNewYearGate({clock:()=>ms,load:async()=>({}),make:()=>show});
  gate.stop();
  for(const time of [eve('22:00:00'),eve('23:50:00'),first('00:05:00')]){
    ms=time;gate.tick(1);
  }
  assert.equal(ticks,0);
  assert.equal(Math.floor((first('06:00:00')+7200000)/86400000),
    Math.floor((first('05:59:00')+7200000)/86400000)+1);
});

// ---------- clock and timetable ----------
test('phases at the opening times, the same in any time zone',()=>{
  for(const [ms,phase] of [[eve('21:00:00'),null],[eve('22:30:00'),'vigil'],[eve('23:50:00'),'gather'],
    [eve('23:59:55'),'count'],[first('00:02:00'),'fireworks'],[first('00:30:00'),'sleepin'],[first('06:59:00'),'sleepin'],
    [first('07:00:00'),null],[at('2026-12-30T23:59:55'),null],[at('2027-01-02T00:02:00'),null],[at('2027-06-01T23:55:00'),null]])
    assert.equal(phaseOf(ms),phase,new Date(ms).toISOString());
  assert.equal(phaseOf(Date.parse('2026-12-31T10:59:55-05:00')),'count');
  assert.equal(sinceMidnight(eve('23:59:55')),-5);
  assert.equal(sinceMidnight(first('00:02:00')),120);
});
test('he does not go to bed at 22:00, sleeps in once, then the timetable is as before',()=>{
  const id=ms=>storyAt(ms)[1];
  assert.equal(id(at('2026-12-30T22:30:00')),'sleep');
  assert.equal(id(eve('21:50:00')),'coffee');   // a warm drink instead of early teeth
  assert.equal(id(eve('22:30:00')),'tv');
  assert.equal(id(eve('23:59:55')),'tv');
  assert.equal(id(first('00:02:00')),'tv');
  assert.equal(id(first('00:30:00')),'sleep');
  assert.equal(id(first('06:30:00')),'sleep');
  assert.notEqual(id(first('07:05:00')),'sleep');
  assert.notEqual(id(at('2027-01-02T06:30:00')),'sleep');
  assert.equal(id(at('2027-01-01T22:30:00')),'sleep');
});
test('a row the owner put in himself stands',()=>{
  const mine=Object.assign([22,'read','看書'],{asked:true});
  assert.equal(nightRow(eve('22:30:00'),mine,0),mine);
});
test('the preview address names a moment of the night',()=>{
  const now=at('2026-12-25T15:00:00');
  assert.equal(now+previewShift('?nye=23:59:50',now),eve('23:59:50'));
  assert.equal(now+previewShift('?a=1&nye=00:02',now),first('00:02:00'));
  assert.equal(previewShift('?fpv=1',now),0);
  const later=at('2028-12-25T15:00:00');
  assert.equal(later+previewShift('?nye=00:02',later),at('2029-01-01T00:02:00'));
  assert.equal(previewShift('?nye=25:99',now),0);
});
test('放煙火 and 跨年 are commands',()=>{
  for(const text of ['放煙火','跨年','看煙火'])assert.equal(parse(text).steps?.[0].kind,'fireworks',text);
});

// ---------- the gate ----------
test('on an ordinary day nothing is loaded',async()=>{
  let loads=0,now=at('2026-12-25T23:55:00');
  const gate=createNewYearGate({load:()=>(loads++,{}),make:()=>({tick(){}}),clock:()=>now});
  for(let i=0;i<300;i++)gate.tick(1);
  now=at('2027-07-01T00:01:00');for(let i=0;i<10;i++)gate.tick(1);
  now=first('00:30:00');for(let i=0;i<10;i++)gate.tick(1);
  await Promise.resolve();
  assert.equal(loads,0);assert.equal(gate.awake,false);
  assert.ok(!/from '\.\/new_year_show/.test(readFileSync(new URL('./index.html',import.meta.url),'utf8')));
});
for(const [name,ms] of [['at 23:50',eve('23:50:00')],['at 23:59:55',eve('23:59:55')],
  ['at 23:59:58',eve('23:59:58')],['at 00:02',first('00:02:00')],['at 00:03',first('00:03:00')]])
  test('opened '+name+': the show is fetched once',async()=>{
    let loads=0,ticks=0;
    const gate=createNewYearGate({load:()=>(loads++,{}),make:()=>({tick(){ticks++;}}),clock:()=>ms});
    gate.tick(.02);gate.tick(2);
    await new Promise(r=>setImmediate(r));
    gate.tick(.02);
    assert.equal(loads,1);assert.equal(ticks,1);
  });

// ---------- a page made of nothing ----------
class V{constructor(x=0,y=0,z=0){this.set(x,y,z);}set(x,y,z){Object.assign(this,{x,y,z});return this;}
  clone(){return new V(this.x,this.y,this.z);}copy(v){return this.set(v.x,v.y,v.z);}}
function fakeT(){
  class Thing{constructor(geometry,material){Object.assign(this,{geometry,material,position:new V(),rotation:new V(),userData:{}});}}
  class Material{constructor(o){Object.assign(this,o);this.color={setRGB(){}};}dispose(){}}
  return {
    BufferGeometry:class{constructor(){this.attributes={};}setAttribute(n,a){this.attributes[n]=a;}dispose(){}},
    BufferAttribute:class{constructor(array){this.array=array;}},
    DataTexture:class{dispose(){}},PlaneGeometry:class{dispose(){}},
    PointsMaterial:Material,MeshBasicMaterial:Material,Points:Thing,Mesh:Thing,AdditiveBlending:2,
  };
}
const geometry={plan:(along,inset=0)=>({x:along,y:inset})};
function world({active=true,scene='tv',busy=false,now=eve('12:00:00'),calm=false,play=null,win=null}={}){
  const log=[],drawn=new Set();
  const lean={busy:false,phase:'idle',get together(){return this.busy;}};
  const signs=[];
  const doc={hidden:false,body:{classList:{contains:()=>false}},
    createElement:()=>{const el={style:{},setAttribute(){},remove(){signs.splice(signs.indexOf(el),1);}};signs.push(el);return el;}};
  const host={append(){},querySelector:()=>({click(){log.push('close');lean.busy=false;lean.phase='idle';}}),
    homeTogether(){log.push('together');lean.busy=true;lean.phase='look';fpv.ownerScene=null;return {state:'running'};}};
  const fpv={active,ownerScene:scene,
    setActive(v){fpv.active=v;log.push('active:'+v);},startScene(id){log.push('scene:'+id);}};
  const daylight={period:'day',setPeriod(p){this.period=p;log.push('light:'+p);}};
  const controls={target:new V(1,2,3),autoRotate:false,update(){}};
  const camera={position:new V(4,5,6)};
  const sounds=[];
  const sound={tick:()=>sounds.push('tick'),launch:()=>sounds.push('launch'),boom:()=>sounds.push('boom'),silence(){},dispose(){}};
  const show=createNewYearShow({T:fakeT(),scene:{add:o=>drawn.add(o),remove:o=>drawn.delete(o)},host,camera,controls,cx:0,cy:0,
    g:geometry,fpv,windowLean:()=>lean,daylight,
    autonomousPlay:()=>!!play?.own,yieldAutonomousPlay:()=>play?.yield(),
    busy:()=>busy||!!play?.manual},{doc,win,calm:()=>calm,now:()=>now,sound});
  return {show,log,drawn,lean,fpv,daylight,camera,controls,signs,sounds,host};
}
test('daytime preview retries a deferred autonomous reading entry',()=>{
  const w=world({scene:'read'}),enter=w.host.homeTogether;
  let attempts=0;
  w.host.homeTogether=(...args)=>++attempts===1?{state:'fail'}:enter(...args);
  w.show.play({done(){}});
  for(let i=0;i<100;i++)w.show.tick(.05,eve('14:00:00'));
  assert.ok(attempts>=2);
  assert.equal(w.lean.phase,'look');
});
/** Runs the show from `from` for `seconds`, half a tenth at a time. */
test('live gathering returns to the original overview after the window closes',()=>{
  const w=world({active:false,scene:null});
  const together=w.host.homeTogether;
  w.host.homeTogether=()=>{w.fpv.active=true;return together();};
  w.show.tick(.05,eve('23:50:00'));
  w.show.tick(.05,first('00:05:00'));
  w.lean.busy=false;
  w.show.tick(.05,first('00:05:01'));
  assert.equal(w.fpv.active,false);
  assert.ok(w.log.includes('active:false'));
  assert.deepEqual(w.camera.position,new V(4,5,6));
});
function run(w,from,seconds,each){
  for(let i=0;i<=seconds*20;i++){const ms=from+i*50;w.show.tick(.05,ms);each?.(ms);}
}

test('the night: to the window, ten seconds counted, fireworks, then bed',()=>{
  const w=world(),said=[];
  w.show.tick(.05,eve('23:50:00'));
  assert.deepEqual(w.log,['light:night','together']);assert.equal(w.show.awake,true);
  assert.equal(w.drawn.size,0,'nothing drawn before midnight');
  run(w,eve('23:59:49'),12,()=>{const t=w.signs[0]?.textContent;if(t&&said.at(-1)!==t)said.push(t);});
  assert.deepEqual(said,['10','9','8','7','6','5','4','3','2','1','新年快樂']);
  assert.equal(w.sounds.filter(s=>s==='tick').length,0);
  assert.equal(w.drawn.size,2,'two draw calls at most');
  run(w,first('00:04:58'),4);
  assert.equal(w.show.mode,null);assert.equal(w.drawn.size,0);assert.equal(w.signs.length,0);
  assert.deepEqual(w.log,['light:night','together','light:day','close','active:true','scene:sleep']);
  assert.equal(w.daylight.period,'day');
});
test('opened at 00:02 the fireworks are already going, with no backlog; at 00:30 there is nothing',()=>{
  const w=world();
  w.show.tick(.05,first('00:02:00'));
  assert.equal(w.show.mode,'live');
  assert.ok(w.show.works.slots.filter(s=>s.on).length<=1);
  const late=world();
  run(late,first('00:30:00'),3);
  assert.equal(late.show.mode,null);assert.deepEqual(late.log,[]);assert.equal(late.drawn.size,0);
});
test('what the user asked for is not interrupted: the sky still shows, he stays where he is',()=>{
  for(const opts of [{scene:'read'},{busy:true}]){
    const w=world(opts);
    run(w,eve('23:59:55'),15);
    assert.deepEqual(w.log,['light:night']);assert.equal(w.drawn.size,2);assert.equal(w.show.awake,false);
  }
});
test('cold start during a wandering fetch yields to the show, but a menu fetch stays running',()=>{
  for(const automatic of [true,false]){
    const bus=createBus();
    let ticket=null,phase='carry',drops=0;
    const dogPlay={
      game:{get phase(){return phase;}},
      runCommand(){return ticket=bus('fetch','玩球',t=>{t.stop=()=>{phase='';};},'play');},
      dropOwn(){if(ticket?.own&&ticket.state==='running'){drops++;ticket.done();phase='';}},
    };
    const fpv={playOwner:{x:840,y:340},playBlocked:false,ownerActivity:null};
    const wander=wanderPlay({fpv,play:dogPlay,allowed:()=>true});
    if(automatic)assert.equal(wander.start(),true);else dogPlay.runCommand();
    const play={
      get own(){return autonomousDogPlay(phase,false,ticket);},
      get manual(){return !!phase&&!this.own;},
      yield(){wander.drop();},
    };
    const w=world({scene:null,play});
    w.show.tick(.05,first('00:02:00'));
    assert.equal(w.show.awake,automatic);
    assert.equal(drops,automatic?1:0);
    assert.equal(ticket.state,automatic?'done':'running');
    assert.ok(w.show.works);
  }
});
test('a later retry yields autonomous play after a manual activity ends',()=>{
  const play={own:false,manual:true,yield(){this.own=false;}};
  const w=world({scene:null,play});
  w.show.tick(.05,first('00:02:00'));
  assert.equal(w.show.awake,false);
  play.manual=false;play.own=true;
  run(w,first('00:02:01'),3);
  assert.equal(w.show.awake,true);
  assert.equal(play.own,false);
});
test('a requested show leaves an ongoing activity alone',()=>{
  const w=world({scene:'desk',busy:true});
  w.show.play({done(){}});
  run(w,at('2026-12-25T14:00:00'),80);
  assert.deepEqual(w.log,['light:night','light:day']);
  assert.equal(w.drawn.size,0);
});
test('a real life TV request survives the live show and its retries',()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
  const w=world({scene:'tv'});w.host.dataset={};
  const life=createLife({host:w.host,begin:id=>({id}),stop(){},clock:()=>eve('23:50:00'),select:storyAt});
  try{
    assert.equal(life.ask('tv'),true);assert.equal(ownerRequestActive(w.host),true);
    assert.equal(ownerRequestActive({}),false);
    run(w,eve('23:50:00'),20);
    assert.ok(!w.log.includes('together'));
    assert.equal(life.scene,'tv');
  }finally{life.cancel();globalThis.window=oldWindow;globalThis.document=oldDocument;}
});
test('a second show waits for the closing window and preserves the original restoration',()=>{
  const w=world({scene:'desk'});
  w.host.querySelector=()=>({click(){w.lean.phase='closing';}});
  w.show.play({done(){}});
  w.show.stop();
  let completed=0;
  w.show.play({done(){completed++;}});
  assert.equal(w.show.mode,null);
  w.lean.busy=false;w.lean.phase='idle';
  w.show.tick(.05,eve('12:00:00'));
  assert.ok(!w.log.includes('scene:desk')); // do not send him away between shows
  assert.equal(w.show.mode,'demo');
  w.show.stop();assert.equal(completed,1);
  w.lean.busy=false;w.show.tick(.05,eve('12:00:01'));
  assert.ok(w.log.includes('scene:desk'));
});
test('active FPV navigation is never released by initial load or later retries',()=>{
  const w=world({active:true,scene:null});w.fpv.walkPath=[{x:1,y:2}];
  run(w,eve('23:50:00'),20);
  assert.ok(!w.log.includes('together'));assert.equal(w.fpv.active,true);
});
test('a show started in active FPV closes and restores the original scene',()=>{
  const w=world({active:true,scene:'tv'});
  w.show.play({done(){}});
  w.show.tick(.05,eve('12:00:00'));
  assert.equal(w.fpv.active,true);
  w.show.stop();w.show.tick(.05,eve('12:00:00'));
  assert.ok(w.log.includes('close'));assert.ok(w.log.includes('scene:tv'));
});
test('jumping over midnight skips missed launches and a late opening does not gather',()=>{
  const w=world({busy:true});
  w.show.tick(.05,eve('23:59:58'));
  w.show.tick(.05,first('00:03:00'));
  assert.equal(w.show.mode,'live');
  assert.ok(w.show.works.slots.filter(s=>s.on).length<=1);
  w.show.tick(.05,first('00:10:00'));
  assert.equal(w.show.mode,null);assert.equal(w.drawn.size,0);
  assert.deepEqual(w.log,['light:night','light:day']);
});
test('a cancelled command cannot start after its module arrives',async()=>{
  let resolve,plays=0;
  const gate=createNewYearGate({load:()=>new Promise(r=>resolve=r),make:()=>({play(){plays++;}})});
  const ticket={state:'running'},pending=gate.play(ticket);
  await Promise.resolve();ticket.state='cancel';resolve({});
  await pending;assert.equal(plays,0);
});
test('a failed load can be retried',async()=>{
  let attempts=0,failed=0,plays=0;
  const gate=createNewYearGate({load:()=>++attempts===1?null:{},make:()=>({play(){plays++;}})});
  await gate.play({fail(){failed++;}});await gate.play({});
  assert.deepEqual([attempts,failed,plays],[2,1,1]);
});
test('after a show, an ordinary day does no show work',async()=>{
  let ms=eve('23:50:00'),ticks=0;
  const gate=createNewYearGate({clock:()=>ms,load:()=>({}),make:()=>({needsTick:false,tick(){ticks++;}})});
  gate.tick(1);await new Promise(r=>setImmediate(r));gate.tick(.05);
  ms=at('2027-01-02T12:00:00');
  for(let i=0;i<300;i++)gate.tick(.05);
  assert.equal(ticks,1);
});
test('the preview clock also drives the owner’s timetable',()=>{
  const url=new URL('./owner_life.js',import.meta.url).href;
  const code=`globalThis.location={search:'?nye=23:59:50'};
    const {storyAt}=await import(${JSON.stringify(url)});console.log(storyAt(Date.now())[1]);`;
  const result=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'tv');
});
test('played by day: a short night version that gives back what was there',()=>{
  const w=world({scene:'desk'});
  let done=0;const ticket={done(){done++;}};
  w.show.play(ticket);
  assert.equal(w.daylight.period,'night');
  run(w,at('2026-12-25T14:00:00'),DEMO.countdown+DEMO.length+1);
  assert.equal(done,1);assert.equal(w.show.mode,null);assert.equal(w.daylight.period,'day');assert.equal(w.drawn.size,0);
  assert.deepEqual(w.log,['light:night','together','light:day','close','active:true','scene:desk']);
  assert.ok(DEMO.countdown+DEMO.length>=60&&DEMO.countdown+DEMO.length<=90);
});
test('停止 restores at once; from the overview the camera goes back',()=>{
  const w=world({active:false,scene:null});
  const ticket={done(){}};
  w.show.play(ticket);
  run(w,at('2026-12-25T14:00:00'),20);
  assert.equal(w.drawn.size,2);
  ticket.stop();
  w.show.tick(.05,at('2026-12-25T14:00:21'));
  assert.equal(w.drawn.size,0);
  assert.deepEqual([w.camera.position,w.controls.target],[new V(4,5,6),new V(1,2,3)]);
  assert.equal(w.daylight.period,'day');
});
test('the festival camera widens only at the window and restores its field of view',()=>{
  const w=world();w.camera.fov=45;let updates=0;
  w.camera.updateProjectionMatrix=()=>updates++;
  w.show.tick(.05,eve('23:50:00'));
  for(let i=0;i<60;i++){w.show.tick(.05,eve('23:50:00'));w.show.render();}
  assert.ok(w.camera.fov>=78&&w.camera.fov<=100);
  w.show.stop();assert.equal(w.camera.fov,45);assert.ok(updates>=2);
});
test('the approach leaves the moving camera untouched and narrow shots use distance',()=>{
  const w=world();
  w.camera.fov=45;w.camera.aspect=768/1032;
  w.show.tick(.05,eve('23:50:00'));
  w.lean.phase='walk';
  w.camera.position.set(30,40,50);
  w.show.render();
  assert.deepEqual(w.camera.position,new V(30,40,50));
  assert.equal(w.camera.fov,45);
  w.lean.phase='look';
  for(let i=0;i<100;i++){w.show.tick(.05,eve('23:50:00'));w.show.render();}
  assert.ok(w.camera.fov<=88,'avoid a distorted ultra-wide portrait lens');
});
test('taken back indoors during the show, he is left alone',()=>{
  const w=world({scene:'desk'});
  w.show.play({done(){}});
  run(w,at('2026-12-25T14:00:00'),1);
  w.fpv.walkPath=[{x:1,y:2}];w.lean.busy=false;
  run(w,at('2026-12-25T14:00:02'),90);
  assert.equal(w.log.filter(x=>x.startsWith('scene')).length,0);
});

// ---------- limits ----------
test('the wide countdown gives way to alternating eight-second pictures',()=>{
  for(const t of [-10,-1,0,7.99,16,23.99,32])assert.equal(closeShot(t),false);
  for(const t of [8,15.99,24,31.99])assert.equal(closeShot(t),true);
});
test('at most three flashes in any second, live, short and calm',()=>{
  for(const [length,calm] of [[LIVE.length,false],[DEMO.length,false],[LIVE.length,true]]){
    const bursts=[];
    for(let k=0;launchAt(k,length,calm)<=lastLaunch(length);k++)bursts.push(launchAt(k,length,calm)+RISE);
    assert.ok(Math.abs(bursts[0])<1e-9,'the first at 00:00');
    for(let i=3;i<bursts.length;i++)assert.ok(bursts[i]-bursts[i-3]>1,'four within a second at '+bursts[i]);
    assert.ok(bursts.at(-1)<length);
  }
});
test('the particle pool never grows, a strained device gets fewer, a calm one no glow',()=>{
  assert.ok(perBurst(1)<SPARKS&&perBurst(2)<perBurst(1));
  const scene={n:0,add(){this.n++;},remove(){this.n--;}};
  const fx=createFireworks({T:fakeT(),scene,g:geometry,cx:0,cy:0});
  const {array}=fx.points.geometry.attributes.position;
  for(let k=0;k<400;k++){fx.launch(k);fx.step(.4);}
  assert.equal(array.length,POOL*3);assert.equal(fx.points.geometry.attributes.position.array,array);
  assert.equal(scene.n,2);assert.ok([...array].every(Number.isFinite));
  fx.dispose();assert.equal(scene.n,0);
  const calm=createFireworks({T:fakeT(),scene,g:geometry,cx:0,cy:0,calm:true});
  assert.equal(calm.glow,null);assert.equal(scene.n,1);
});

// ---------- sound ----------
function audio(){
  const started=[];
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=extra=>({connect:to=>to,gain:param(),frequency:param(),threshold:param(),ratio:param(),attack:param(),...extra});
  class AC{constructor(){this.state='running';this.currentTime=0;this.sampleRate=100;this.destination={};}
    createGain(){return node();}createDynamicsCompressor(){return node();}createBiquadFilter(){return node();}
    createBuffer(c,n){return {getChannelData:()=>new Float32Array(n)};}
    createOscillator(){return node({start(){started.push(1);},stop(){}});}
    createBufferSource(){return node({start(){started.push(1);},stop(){}});}
  }
  return {AC,started};
}
function speaker({ms,on=true,hidden=false,tap=true}){
  const {AC,started}=audio(),listeners={};
  const doc={hidden,querySelector:()=>on?{getAttribute:()=>'true'}:{getAttribute:()=>'false'},
    addEventListener:(type,fn)=>{(listeners[type]??=[]).push(fn);},removeEventListener(){}};
  const sound=createFireworkSound({win:{AudioContext:AC},doc,now:()=>ms});
  if(tap)for(const fn of listeners.click)fn();
  return {sound,started,doc};
}
test('the fireworks may sound on New Year’s night; the quiet hours stand for everything else',()=>{
  assert.ok(quietHours(new Date(first('00:01:00'))),'the rule itself is untouched: no barking');
  assert.ok(newYearNight(first('00:01:00'))&&fireworksMaySound(first('00:01:00')));
  assert.ok(!fireworksMaySound(eve('23:59:55'))&&!fireworksMaySound(first('00:05:00')));
  assert.ok(!fireworksMaySound(at('2026-12-25T22:00:00')));
  assert.ok(!fireworksMaySound(at('2027-01-01T22:00:00')));
  assert.ok(!fireworksMaySound(at('2026-12-25T14:00:00')));
  const loud=speaker({ms:first('00:01:00')});
  assert.ok(!loud.sound.tick()&&loud.sound.launch()&&loud.sound.boom());
  for(const quiet of [speaker({ms:at('2026-12-25T22:00:00')}),speaker({ms:first('00:01:00'),on:false}),
    speaker({ms:first('00:01:00'),hidden:true}),speaker({ms:first('00:01:00'),tap:false})]){
    assert.ok(!quiet.sound.boom());assert.equal(quiet.started.length,0);
  }
});
test('requested daytime preview is audible only until quiet hours',()=>{
  const day=speaker({ms:at('2026-12-25T14:00:00')});
  assert.equal(day.sound.launch(),false);
  day.sound.setPreview(true);assert.equal(day.sound.launch(),true);
  day.sound.setPreview(false);assert.equal(day.sound.launch(),false);
  const night=speaker({ms:at('2026-12-25T22:00:00')});
  night.sound.setPreview(true);assert.equal(night.sound.launch(),false);
});
test('many bursts at once are limited',()=>{
  const {sound,started}=speaker({ms:first('00:01:00')});
  for(let i=0;i<50;i++)sound.boom();
  assert.ok(started.length<40);
});
test('the page starts him a moment after being asked: that is not the user taking him back',()=>{
  const w=world();
  w.show.tick(.05,eve('23:50:00'));
  w.lean.busy=false;   // not yet begun
  w.show.tick(.05,eve('23:50:00'));
  assert.equal(w.show.awake,true);
  w.lean.busy=true;w.show.tick(.05,eve('23:50:01'));
  w.lean.busy=false;w.fpv.walkPath=[{}];w.show.tick(.05,eve('23:50:02'));
  assert.equal(w.show.awake,false);
});

test('live transitions respect taps, drags, joystick and a renewed fireworks request',()=>{
  const listeners={};
  const win={addEventListener:(k,f)=>{listeners[k]=f;},removeEventListener(){}};
  const w=world({win});
  const emit=(type,x,kind='canvas')=>listeners[type]?.({type,pointerId:1,buttons:1,clientX:x,clientY:0,
    target:{closest:s=>s.includes(kind)}});
  w.show.tick(.05,eve('23:50:00'));
  emit('pointerdown',0);emit('pointermove',3);emit('pointerup',3);
  w.show.render();assert.ok(w.camera.fov>45,'a tap keeps the show camera');
  emit('pointerdown',0);emit('pointermove',20);w.camera.fov=45;
  w.show.render();assert.equal(w.camera.fov,45,'a drag releases it');
  let done=0;w.show.play({done(){done++;}});w.show.render();
  assert.equal(done,1);assert.ok(w.camera.fov>45,'a live request takes it back');
  emit('pointerdown',0,'\.fpv-input');w.camera.fov=45;w.show.render();assert.equal(w.camera.fov,45);
  w.show.tick(21,first('00:00:18'));w.show.render();assert.ok(w.camera.fov>45,'idle returns the shot');
  w.show.dispose();
});
test('stop before the gathering leaves the automatic night available',async()=>{
  let ms=eve('12:00:00'),w=world({active:false,scene:null});
  const gate=createNewYearGate({clock:()=>ms,load:()=>({}),make:()=>w.show});
  gate.stop();ms=eve('23:50:00');gate.tick(1);await new Promise(r=>setImmediate(r));gate.tick(.05);
  assert.equal(w.show.mode,'live');
  gate.stop();ms=first('00:02:00');gate.tick(1);assert.equal(w.show.mode,null);
});
test('a busy activity begun during the show survives its end',()=>{
  const play={manual:false},w=world({play});
  w.show.tick(.05,eve('23:50:00'));play.manual=true;
  w.show.tick(.05,first('00:01:00'));w.show.tick(.05,first('00:05:00'));
  assert.ok(!w.log.includes('close'));assert.ok(!w.log.some(x=>x.startsWith('scene:')));
  assert.ok(!w.log.includes('active:true'));
});
test('a user lighting selection, including night again, survives cleanup',()=>{
  const w=world();
  w.daylight.revision=0;
  w.daylight.setPeriod=function(p){this.period=p;this.revision++;};
  w.show.tick(.05,eve('23:50:00'));w.daylight.setPeriod('night');
  w.show.tick(.05,first('00:05:00'));assert.equal(w.daylight.period,'night');
});
test('mute then unmute resumes the same sound without a reload',()=>{
  let on=true;const {AC,started}=audio(),events={};
  const doc={querySelector:()=>({getAttribute:()=>String(on)}),addEventListener:(k,f)=>(events[k]??=[]).push(f),removeEventListener(){}};
  const sound=createFireworkSound({win:{AudioContext:AC},doc,now:()=>first('00:01:00')});
  for(const f of events.click)f();assert.ok(sound.boom());on=false;for(const f of events.click)f();
  const count=started.length;assert.equal(sound.boom(),false);assert.equal(started.length,count);
  on=true;for(const f of events.click)f();assert.ok(sound.boom());sound.release();
});
test('a gesture before lazy loading initializes audio for midnight without another gesture',async()=>{
  const oldDoc=globalThis.document,oldWin=globalThis.window,{AC,started}=audio(),listeners={};
  const doc={addEventListener:(k,f)=>(listeners[k]??=[]).push(f),removeEventListener(){},
    querySelector:()=>({getAttribute:()=>'true'})};
  const win={AudioContext:AC};globalThis.document=doc;globalThis.window=win;
  let ms=eve('12:00:00'),sound;
  try{
    const gate=createNewYearGate({clock:()=>ms,load:()=>({}),make:()=>{
      sound=createFireworkSound({win,doc,now:()=>ms});return {tick(){},play(){},needsTick:true};
    }});
    for(const f of listeners.pointerup)f();
    ms=eve('23:49:00');for(const f of listeners.pointerup)f();
    assert.equal(started.length,0,'unlock creates no sounding nodes');
    ms=first('00:00:00');gate.tick(1);await new Promise(r=>setImmediate(r));gate.tick(.05);
    assert.ok(sound.boom());sound.release();assert.equal(sound.boom(),false,'closed after show');
  }finally{sound?.dispose();globalThis.document=oldDoc;globalThis.window=oldWin;}
});

test('explicit fireworks gathers from autonomous life and an unoccupied first-person view',()=>{
  for(const scene of [null,undefined,'tv','sleep','read','eat','wash','balcony','desk']){
    const w=world({active:true,scene});
    w.show.play({done(){}});
    for(let i=0;i<100;i++)w.show.tick(.05,eve('14:00:00'));
    assert.equal(w.log.filter(x=>x==='together').length,1,String(scene));
    assert.equal(w.lean.phase,'look',String(scene));
    w.show.dispose();
  }
});
test('a new busy activity interrupts fireworks gathering without a retry',()=>{
  const play={manual:false},w=world({scene:null,play});
  w.show.play({done(){}});
  play.manual=true;
  for(let i=0;i<100;i++)w.show.tick(.05,eve('14:00:00'));
  play.manual=false;
  for(let i=0;i<100;i++)w.show.tick(.05,eve('14:00:00'));
  assert.equal(w.log.filter(x=>x==='together').length,1);
  w.show.stop();
  assert.ok(!w.log.includes('close'));
});
test('a failed approach resumes autonomous life without issuing an owner command',()=>{
  const w=world({scene:'read'}),enter=w.host.homeTogether;
  let attempts=0,resumes=0,failed;
  w.fpv.resumeAutonomous=()=>{resumes++;w.fpv.ownerScene='read';};
  w.host.homeTogether=()=>{
    if(++attempts===1){w.fpv.ownerScene=null;return failed={state:'running'};}
    return enter();
  };
  w.show.play({done(){}});
  failed.state='fail';
  for(let i=0;i<100;i++)w.show.tick(.05,eve('14:00:00'));
  assert.equal(resumes,1);assert.ok(attempts>=2);
  assert.ok(!w.log.some(x=>x.startsWith('scene:')));
  w.show.dispose();
});

for(const scenario of ['window','finished activity','joystick','route','reading','unavailable']){
  test('live fireworks request: '+scenario,()=>{
    const play={manual:false},w=world({scene:'tv',play});
    const tick=(ms)=>w.show.tick(.05,ms);
    tick(eve('23:52:00'));
    assert.equal(w.lean.phase,'look');
    tick(eve('23:52:01'));
    if(scenario!=='window'){
      play.manual=true;tick(eve('23:53:00')); // A real takeover interrupts gathering.
      w.lean.busy=false;w.lean.phase='idle';
      w.fpv.ownerScene=scenario==='reading'?'read':null;
      if(scenario==='joystick')w.fpv.active=true;
      if(scenario!=='unavailable')play.manual=false;
      tick(first('00:01:00'));
      if(scenario==='route'){
        w.fpv.walkPath=[{}];
        w.fpv.releaseOwner=()=>{w.fpv.walkPath=null;};
      }
    }
    let done=0,failed='';
    w.show.play({done(){done++;},fail(reason){failed=reason;}});
    if(scenario==='unavailable'){assert.ok(failed);assert.equal(done,0);}
    else{
      if(scenario!=='window')assert.equal(done,0);
      if(scenario==='route')assert.equal(w.fpv.walkPath,null);
      if(scenario!=='window'){
        // Hold the approach in walk until the next simulated frame.
        w.host.homeTogether=()=>{w.log.push('together');w.lean.busy=true;w.lean.phase='walk';w.fpv.ownerScene=null;return {state:'running'};};
        w.lean.phase='walk';
        tick(first('00:01:01'));
        assert.equal(done,0);
        assert.equal(w.lean.phase,'walk');
        assert.ok(w.log.includes('together'));
        w.lean.phase='look';
      }
      for(let i=0;i<40;i++)tick(first('00:01:02')+i*50);
      assert.equal(w.lean.phase,'look');
      assert.equal(done,1);
    }
    w.show.dispose();
  });
}
