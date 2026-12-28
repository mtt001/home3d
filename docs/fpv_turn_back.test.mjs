import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TURN_SPEED} from './avatar_pivot.js';

// The body's heading as fpv.js decides it each frame: its own lines, run over the states a game
// goes through. Stroking her turns him; the next throw came with no heading of its own.
const src=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
const cut=(from,to)=>{const a=src.indexOf(from),b=src.indexOf(to,a);assert.ok(a>0&&b>a,from);return src.slice(a,b+to.length);};
const back=+(/const BACK_SPEED=([\d.]+)/.exec(src)?.[1]??TURN_SPEED);
const frame=new Function('s',
  'const {events,upright,life,workout,journey,walking,turn,playActor,manualYaw,travelYaw,routeYaw,lastAvatarPoint,yaw,dt,clamp,TURN_SPEED,BACK_SPEED}=s;let {stopHeading,petYaw}=s;'+
  cut('if (!events.avatarEnabled() || !upright','else if (walking) stopHeading = travelYaw;')+'\n'+
  cut('const petFace=playActor?.gesture?.face;','?? stopHeading ?? yaw;')+
  'Object.assign(s,{stopHeading,petYaw});return bodyYaw;');

const deg=r=>r*180/Math.PI,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
for(const [dog,face] of [['瑪吉',-1.07],['莎拉',2.7]])for(const gap of [0,5,20])test(`${dog}: a throw ${gap} frames after the stroke turns him back step by step`,()=>{
  const s={events:{avatarEnabled:()=>true,isSeated:()=>false},upright:true,life:{},workout:{phase:'off'},journey:{phase:'idle'},walking:false,turn:0,
    manualYaw:null,travelYaw:null,routeYaw:null,stopHeading:null,petYaw:null,lastAvatarPoint:{yaw:0},yaw:0,dt:1/60,
    clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),TURN_SPEED,BACK_SPEED:back};
  let worst=0,now=0;
  const run=(n,gesture)=>{for(let i=0;i<n;i++){s.playActor=gesture&&{gesture};const y=frame(s);worst=Math.max(worst,Math.abs(deg(wrap(y-now))));now=y;s.lastAvatarPoint={yaw:y};}};
  run(120,{phase:'pet',face});
  assert.ok(Math.abs(wrap(now-face))<.02,'he faces her while stroking');
  run(gap,null);
  run(120,{phase:'ready'});
  assert.ok(worst<=3,'most in one frame: '+worst.toFixed(1)+' degrees');
  assert.ok(Math.abs(now)<.06,'facing the throw: '+deg(now).toFixed(1));
});

test('the throw waits until he faces where it goes',()=>{
  assert.match(src,/get playOwner\(\)\{[^\n]*turning:petYaw!==null/);
  assert.match(readFileSync(new URL('./dog_play.js',import.meta.url),'utf8'),/case 'ready':\s*if\(age>1\.30&&!player\?\.turning\)/);
});
