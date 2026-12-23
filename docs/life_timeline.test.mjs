import test from 'node:test';
import assert from 'node:assert/strict';
import {quietReason,captureView,restoreView,reelFrames,createReelPlayer} from './life_timeline.js';
import {dailyBook,activities} from './companion_journal.js';

test('captures a local camera view and restores it from a timeline entry',()=>{
  const camera={position:{value:[1,2,3],toArray(){return this.value},fromArray(v){this.value=v},clone(){return {x:0,y:0,z:0,toArray(){return [this.x,this.y,this.z]}}}},getWorldDirection(v){v.x=3;v.y=3;v.z=3;return v}};
  const controls={target:{value:[4,5,6],fromArray(v){this.value=v}},update(){this.updated=true}};
  const view=captureView(camera,controls);
  assert.deepEqual(view.aim,[4,5,6]);
  camera.position.value=[0,0,0];controls.target.value=[0,0,0];
  let leftLife=false;
  assert.equal(restoreView({camera,controls,fpv:{active:true,setActive(v){leftLife=!v}}},view),true);
  assert.deepEqual(camera.position.value,[1,2,3]);
  assert.deepEqual(controls.target.value,[4,5,6]);
  assert.equal(controls.updated,true);
  assert.equal(leftLife,false,'returning to a recorded moment must keep the room active');
});

test('daily film replays only highlighted activities and interleaves local stills',()=>{
  const entries=[{time:'09:00',text:'散步',command:'開始散步',highlighted:false},{time:'10:00',text:'玩球',command:'陪瑪吉玩',highlighted:true}];
  const stills=[{time:'09:30',src:'data:image/jpeg;base64,YWJj'}];
  assert.deepEqual(reelFrames(entries,stills).map(f=>[f.time,f.kind]),[['09:30','still'],['10:00','activity']]);
  const fallback=reelFrames(entries,[]);
  assert.equal(fallback.length,1);
  assert.equal(fallback[0].command,'陪瑪吉玩');
  assert.equal(fallback[0].duration,6000,'leave time for the recorded action and camera to settle');
  assert.equal(reelFrames(entries.slice(0,1),[]).length,0,'unhighlighted activity should not become a text card');
  assert.deepEqual(reelFrames([],[]),[]);
});

test('daily film starts only on play, pauses, resumes and replays from the first frame',()=>{
  let clock=0,id=0;const pending=new Map(),seen=[];
  const setTimer=(fn,delay)=>{const key=++id;pending.set(key,{fn,at:clock+delay});return key;};
  const clearTimer=key=>pending.delete(key);
  const runNext=()=>{const [key,item]=[...pending].sort((a,b)=>a[1].at-b[1].at)[0];pending.delete(key);clock=item.at;item.fn();};
  const frames=[{title:'散步',duration:1000},{title:'玩球',duration:1000}];
  const player=createReelPlayer({frames,onFrame:f=>seen.push(f.title),setTimer,clearTimer,now:()=>clock});
  assert.deepEqual(seen,[]);
  player.play();assert.deepEqual(seen,['散步']);
  clock=400;player.pause();assert.equal(player.playing,false);
  player.play();runNext();assert.deepEqual(seen,['散步','玩球']);
  player.replay();assert.deepEqual(seen,['散步','玩球','散步']);
  player.close();assert.equal(player.playing,false);assert.equal(pending.size,0);
});

test('invalid or unavailable views do not change the camera',()=>{
  const view={eye:[1,2,NaN],aim:[4,5,6]};
  assert.equal(captureView({},{}),undefined);
  assert.equal(restoreView({camera:{},controls:{}},view),false);
});

test('saved FPV target respects the scene orbit minimum when leaving life mode',()=>{
  const camera={position:{toArray:()=>[20,50,3],clone:()=>({})},getWorldDirection:v=>Object.assign(v,{x:0,y:0,z:-1})};
  assert.deepEqual(captureView(camera,{minDistance:150}).aim,[20,50,-147]);
});

test('logging starts enabled, explicit pause persists, and recent repeated moments coalesce',()=>{
  let current=new Date(2026,11,24,9,0),data=null;
  const storage=()=>({getItem:()=>data,setItem:(k,v)=>{data=v;}}),book=dailyBook(storage,()=>current);
  assert.equal(book.read().enabled,true);
  const row=[['tv','life','主人看電視','看電視']];
  book.record(row,{eye:[1,2,3],aim:[4,5,6]});
  book.toggle();assert.equal(book.read().enabled,false);
  book.record(row);assert.equal(book.read().entries.length,1);
  book.toggle();current=new Date(2026,11,24,9,1);book.record(row);
  assert.equal(book.read().entries.length,1);
  current=new Date(2026,11,24,9,4);book.record([]);book.record(row);
  assert.equal(book.read().entries.length,2);
  book.toggle();book.photo('data:image/jpeg;base64,YWJj');
  assert.equal(book.read().enabled,false);
  assert.equal(book.read().photos.length,1,'an explicitly captured still is independent of text logging pause');
});

test('activity replay rows include people and both dogs',()=>{
  assert.deepEqual(activities({walking:true})[0].slice(0,4),['walk','walk','主人帶瑪吉、莎拉出門散步','散步']);
  const rows=activities({phase:'throw',lead:'狗-2'});
  assert.equal(rows[0][2],'莎拉在玩球');
  assert.equal(rows[0][3],'莎拉去玩玩');
});

test('replay respects Taipei quiet hours and waits for arrival before starting the shot',()=>{
  assert.ok(quietReason('play',1260));assert.ok(quietReason('life',329));
  assert.equal(quietReason('play',360),'');assert.equal(quietReason('life',330),'');
  let ready=false,callback,delay,starts=0;
  const p=createReelPlayer({frames:[{duration:6000}],onFrame:()=>{starts++;return ()=>ready;},
    setTimer:(fn,ms)=>{callback=fn;delay=ms;},clearTimer:()=>{}});
  p.play();assert.equal(delay,200);p.pause();p.play();ready=true;callback();
  assert.equal(starts,1);assert.equal(delay,6000);
});
