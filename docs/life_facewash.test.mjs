import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {facewashBeat} from './life_facewash.js';
import {useStorage,add,move,keyOf} from './day_edits.js';
import {match} from './voice_match.js';
import {understand} from './companion.js';
import {parse} from './nl_grammar.js';
import {station,createLife,storyAt,storyDay} from './owner_life.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {createNav} from './fpv_nav.js';
import {createPartitions} from './camera_occlusion.js';
import {counterShot,createOperator,prepareFilm} from './life_camera.js';

test('face washing is a command, finished sentences are not, and hand washing is its own act',()=>{
  for(const text of ['洗臉','洗把臉','該洗臉了','開始洗臉','洗一下臉','洗洗臉','去洗臉','把臉洗一下'])
    assert.equal(parse(text).steps?.[0]?.kind,'facewash',text);
  for(const text of ['臉洗好了','洗臉好了','我洗臉了','洗臉了','洗完臉了'])
    assert.notEqual(parse(text).steps?.[0]?.kind,'facewash',text);
  assert.equal(parse('洗手').steps[0].kind,'handwash');
});
test('voice commands, reports and pause use the same actions as typing',()=>{
  const said=text=>match([text],understand).result?.steps?.map(step=>step.kind);
  assert.deepEqual(said('洗臉'),['facewash']);
  for(const t of ['洗把臉','該洗臉了','開始洗臉'])assert.deepEqual(said(t),['facewash']);
  for(const t of ['先洗臉再刷牙','洗臉，刷牙'])assert.deepEqual(said(t),['facewash','brush']);
  assert.deepEqual(said('桌子擦好了，然後洗臉'),['facewash']);
  assert.deepEqual(said('擦桌子然後洗臉'),['wipe','facewash']);
  assert.deepEqual(said('刷牙然後洗臉'),['brush','facewash']);
  for(const t of ['臉洗好了','洗臉好了','我洗臉了','洗臉了','洗完臉了','不要洗臉','他昨天洗臉'])
    assert.equal(said(t),undefined,t);
  for(const t of ['停止','暫停','pause'])assert.deepEqual(said(t),['stop']);
});
test('two lifts, towel return and interruption close the tap',()=>{
  assert.equal(facewashBeat(5.5).lift,1);
  assert.equal(facewashBeat(10.5).lift,1);
  assert.equal(facewashBeat(8.1).lift,0);
  assert.equal(facewashBeat(17).towel,1);
  assert.equal(facewashBeat(18).towel,1);
  assert.equal(facewashBeat(22).towel,0);
  assert.equal(facewashBeat(22.5).towel,0);
  for(let t=0;t<=24;t+=1/60){
    for(const n of Object.values(facewashBeat(t)))assert.ok(n>=0&&n<=1);
    assert.equal(facewashBeat(t,3.4).tap,0);
    assert.equal(facewashBeat(t,3.4).bend,0);
  }
});
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
applyKitchenPhoto(M.furniture);
const nav=createNav(M,()=>M.furniture);
test('the basin is reachable from four household locations',()=>{
  for(const id of ['tv','desk','bed','cook']){
    // TV and sleep use the same sofa bed. Start beside the separate mattress too.
    const bed=M.furniture.find(i=>i.id==='和室-4');
    const from=id==='bed'?{end:nav.nearestFree({x:bed.x+bed.w/2+20,y:bed.y})}:station(id,M.furniture,nav,nav.spawn());
    assert.ok(from,id);
    const s=station('facewash',M.furniture,nav,from.end);
    assert.ok(s,id);assert.equal(s.itemId,'浴廁-1');assert.equal(s.lasts,24);
    assert.ok(nav.free(s.end.x,s.end.y));
  }
});
test('asking and stopping retain cleanup before release',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    const s=station('facewash',M.furniture,nav,nav.nearestFree({x:700,y:300}));
    const life=createLife({select:storyAt,host:{append(){},dataset:{}},begin:()=>structuredClone(s),stop(){}});
    for(const t of [.1,1,2,4,5.5,7,8.5,10,12,13.5,15,18,20,22]){
      assert.ok(life.ask('facewash'));life.settle();
      for(let f=0;f<Math.ceil(t*60);f++)life.tick(1/60,true,false);
      assert.equal(life.pose.id,'facewash');
      life.cancel();
      if(t<24)assert.equal(life.pose.stow,0);
      for(let f=0;f<360;f++)life.tick(1/60,true,false);
      assert.equal(life.scene,null);assert.equal(life.pose,null);
    }
  }finally{[globalThis.window,globalThis.document]=saved;}
});

test('an owner wash counts for the morning or evening row',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    for(const hour of ['05:37','21:42']){
      const calls=[];
      const at=Date.parse('2027-01-02T'+hour+':00+08:00');
      assert.equal(storyAt(at)[1],'facewash');
      const life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>at,
        begin:id=>{calls.push(id);return station(id,M.furniture,nav,nav.spawn());},stop(){}});
      assert.ok(life.ask('facewash'));life.settle();
      for(let f=0;f<27*60;f++)life.tick(1/60,true,false);
      assert.equal(calls.filter(id=>id==='facewash').length,1,hour);
    }
  }finally{[globalThis.window,globalThis.document]=saved;}
});

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('sculpted palms and towel meet the fitted face',{skip:!three},async()=>{
  const {probe,verifyFacewash}=await import('../tools/life_facewash_probe.mjs');
  const result=await probe({quick:true});
  verifyFacewash(result,{quick:true});
  assert.ok(result.maxima.mainElbowStepCm<=4);
  assert.ok(result.maxima.mainSleeveStepCm<=4);
  assert.ok(!result.maxima.elbowAboveShoulderCm);
  for(const side of [0,1]){
    assert.ok(result.ranges['towelGrip'+side+'Cm'][1]<=2);
    assert.ok(result.ranges['underPalm'+side+'Cm'][1]<=1.5);
  }
});

test('the basin camera stays on the same side throughout the action',()=>{
  const s=station('facewash',M.furniture,nav,nav.spawn());
  const a=counterShot({...s,t:5,id:'facewash'}),b=counterShot({...s,t:18,id:'facewash'});
  assert.deepEqual(a,b);assert.ok(a.urgent);assert.ok(a.eye.y>a.aim.y);
  const between=createPartitions(M,0,0);
  const room=M.rooms.find(r=>r.name==='浴廁').points;
  const inside=(x,z)=>x>room[0][0]&&x<room[2][0]&&z>room[0][1]&&z<room[2][1];
  assert.ok(inside(a.eye.x,a.eye.z));
  assert.equal(between(a.eye.x,a.eye.y,a.eye.z,s.end.x,s.end.y),0);
  for(const aspect of [.75,4/3,16/9]){
    const op=createOperator({boxes:()=>[],between,inside}),now={others:[]};
    const camera={position:{x:150,y:160,z:450},aspect,fov:60,zoom:1};
    for(let f=0;f<1440;f++){
      prepareFilm(now,1/60,{x:s.end.x,z:s.end.y},false,false,{...s,t:f/60},s.yaw,[],0,0,
        camera,{x:150,y:110,z:405},{matches:false},true,false,false);
      const change=op.tick(now);
      if(f)assert.notEqual(change,'cut');
      assert.deepEqual(op.shot.eye,a.eye);
    }
  }
});

function washTimeline(from,to,command){
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
  try{
    const at=t=>Date.parse('2027-01-05T'+t+'+08:00');
    let now=at(from);
    const rows=[],life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
      begin:(id,options)=>{rows.push([id,options?.dawn]);return {id,path:[],lasts:id==='facewash'?24:undefined};},stop(){}});
    life.open();
    for(;now<at(to);now+=250){
      if(command&&now===at(command))assert.ok(life.ask('facewash'));
      life.tick(.25,true,false);
    }
    return rows;
  }finally{[globalThis.window,globalThis.document]=saved;}
}
test('both scheduled and requested dawn washes stay in the dim morning until six',()=>{
  for(const command of [null,'05:33:00']){
    const rows=washTimeline('05:30:00','06:00:00',command);
    assert.deepEqual(rows.map(([id])=>id),['wake','brush','facewash','coffee','desk']);
    assert.ok(rows.every(([,dawn])=>dawn));
  }
});

test('only a wash requested from 20:00 counts for the evening',()=>{
  for(const command of ['19:59:55','20:00:00']){
    const rows=washTimeline('19:59:50','21:44:00',command);
    assert.equal(rows.filter(([id])=>id==='facewash').length,command==='20:00:00'?1:2,command);
  }
});

test('a wash he is given for the afternoon ends, and the evening keeps its own',()=>{
  const day=t=>Date.parse('2027-01-05T'+t+':00+08:00');
  const edits=()=>{const m=new Map();const s={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};useStorage(()=>s);};
  const washes=rows=>rows.filter(([id])=>id==='facewash').length;
  try{
    edits();add('facewash','洗臉 Washing face',15,day('12:00'));
    let rows=washTimeline('14:59:50','15:04:00');
    assert.equal(washes(rows),1);assert.notEqual(rows.at(-1)[0],'facewash');
    assert.equal(washes(washTimeline('14:59:50','21:44:00')),2);
    edits();move(keyOf(storyDay.find(r=>r[1]==='facewash'&&r[0]>12)),15,day('12:00'));
    rows=washTimeline('14:59:50','21:44:00');
    assert.equal(washes(rows),1);assert.notEqual(rows.at(-1)[0],'facewash');
    edits();move(keyOf(storyDay.find(r=>r[1]==='sleep')),20,day('12:00'));
    rows=washTimeline('19:40:50','19:44:00');
    assert.equal(washes(rows),1);assert.notEqual(rows.at(-1)[0],'facewash');
  }finally{const m=new Map();useStorage(()=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}));}
});

test('an early dawn wash keeps the quiet coffee row',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    const at=Date.parse('2027-01-02T05:33:00+08:00');
    const calls=[];
    const life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>at,
      begin:id=>{calls.push(id);return station(id,M.furniture,nav,nav.spawn());},stop(){}});
    assert.ok(life.ask('facewash'));life.settle();
    for(let f=0;f<40*60;f++)life.tick(1/60,true,false);
    assert.ok(!calls.includes('tv'));
  }finally{[globalThis.window,globalThis.document]=saved;}
});
