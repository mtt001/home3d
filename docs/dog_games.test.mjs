import test from 'node:test';
import assert from 'node:assert/strict';
import {createGames,bareWait,IDS,KNEEL,GAMES,PLACES} from './dog_games.js';
import {parse} from './nl_grammar.js';

const three=process.env.HOME3D_THREE_MODULE;
const T=three?await import(three):null;
const makeDogRig=T?(await import('./dog_rig.js')).makeDogRig:null;
const skip=!T&&'needs HOME3D_THREE_MODULE';

// Real dog rigs; a brain and an owner that get where they are sent on the next frame.
function world({settling=0,holding={},state='stand'}={}){
  const groups=new Map(),updates=new Map();
  const poses=IDS.map((id,i)=>{
    const rig=makeDogRig(T,{id,w:24-i,d:58-3*i,h:42,x:0,y:0});
    groups.set(id,rig.root);updates.set(id,rig.root.userData.update);
    return {id,x:760+i*80,y:420,heading:0,state,playArrived:true,token:null,goal:null};
  });
  const brain={poses,playPoint:p=>({x:p.x,y:p.y}),
    playMove(id,p,v,token){const d=poses.find(q=>q.id===id);d.token=token;d.goal=p;d.playArrived=false;d.state='walk';return true;},
    playHold(id,h,state,watchFetch,token){const d=poses.find(q=>q.id===id);d.token=token??{};d.heading=h;d.state=state;d.goal=null;d.playArrived=true;return true;},
    playEnd(t){for(const d of poses)if(d.token===t){d.token=null;d.state='stand';}},
    ownsMove:t=>poses.some(d=>d.token===t),isPlaying:id=>!!poses.find(d=>d.id===id).token};
  const owner={x:905,y:560,yaw:0};let goal=null,gesture=null,wait=settling,released=0,halted=0;
  const said=[];
  const fpv={get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},
    walkOwner(p){goal=p;return ()=>{goal=null;halted++;};},releaseOwner(){released++;},
    get ownerSettling(){return wait>0?'起身':null;},setPlayActor(a){gesture=a?.gesture??null;},get workoutState(){return holding.workout?'running':null;}};
  let shots=0;
  const rig={pawWorld(r,leg,out){const hip=r.getObjectByName(leg);hip.updateWorldMatrix(true,false);return hip.localToWorld(out.set(0,-16,0));},
    liftPaw(r,leg,a){r.getObjectByName(leg).rotation.z+=1.4*a;},
    backPoint(r,t,out,n){r.localToWorld(out.set(13-27*t,32,0));n.set(0,1,0);return out;}};
  const things={treats:[],toys:[],treat(i,at){this.treats[i]=at;},toy(i,at){this.toys[i]=at&&at.clone?.();},basket(){},light(){},reset(){this.treats.length=this.toys.length=0;},follow(){}};
  let n=1;
  const games=createGames({T,busy:()=>holding.busy||'',fpv,brain:()=>brain,groups,cx:0,cy:0,random:()=>(n=n*48271%2147483647)/2147483647,
    say:t=>{if(t)said.push(t);},snap:()=>shots++},rig,things);
  const tick=(dt=1/30)=>{
    wait=Math.max(0,wait-dt);
    if(holding.for>0&&(holding.for-=dt)<=0)holding.workout=holding.busy=null;
    if(games.frozen(dt))return true;
    if(goal){Object.assign(owner,goal);goal=null;}
    for(const d of poses){
      if(d.goal){d.x=d.goal.x;d.y=d.goal.y;d.goal=null;d.playArrived=true;if(d.token?.facing!=null)d.heading=d.token.facing;}
      updates.get(d.id)(dt,{...d,...games.pose(d.id),x:d.x,y:d.y});
      groups.get(d.id).updateMatrixWorld(true);
    }
    games.tick(dt);
    return false;
  };
  return {games,groups,poses,owner,tick,said,things,get walking(){return !!goal;},get halted(){return halted;},get gesture(){return gesture;},get shots(){return shots;},get released(){return released;}};
}
function finish(w,each=null,limit=4000){
  for(let i=0;i<limit&&w.games.active;i++){const frozen=w.tick();each?.(frozen);}
}
const ticket=()=>({state:'running',detail:'',progress(){},done(){this.state='done';},fail(r){this.state='fail';this.detail=r;},cancel(){this.state='cancel';}});

test('every game runs to the end for each dog and for both, then lets the dogs go',{skip},()=>{
  for(const game of Object.keys(GAMES))for(const dogs of [[IDS[0]],[IDS[1]],IDS]){
    const w=world(),t=ticket();
    assert.equal(w.games.start(game,{dogs,ticket:t}),'');
    finish(w);
    assert.equal(t.state,'done',game+' '+dogs+' '+t.detail);
    assert.ok(w.poses.every(p=>!p.token),game+': dogs released');
  }
});

test('the mouth meets the treat on the floor (等一下, 藏零食) and at his fingers (握手)',{skip},()=>{
  for(const game of ['wait','hide','shake'])for(const id of IDS){
    const w=world(),t=ticket();
    w.games.start(game,{dogs:[id],ticket:t});
    let best=Infinity;
    const socket=w.groups.get(id).userData.fetchSocket,m=new T.Vector3();
    let target=null;
    finish(w,()=>{
      const seen=w.things.treats[0];
      if(seen?.isVector3)target=seen.clone();
      if(game==='shake')target=w.gesture?.reaches.find(r=>r.side==='R'&&r.weight>.98)?.target??target;
      if(target){socket.updateWorldMatrix(true,false);best=Math.min(best,socket.getWorldPosition(m).distanceTo(target));}
    });
    assert.ok(best<1,game+' '+id+' nearest '+best.toFixed(2)+' cm');
  }
});

test('瑪吉 fidgets while waiting, 莎拉 holds still',{skip},()=>{
  const w=world();
  w.games.start('wait',{dogs:IDS,ticket:ticket()});
  const range=IDS.map(()=>[Infinity,-Infinity]);
  let waiting=0;
  finish(w,()=>{
    if(!w.said.at(-1)?.startsWith('莎拉，等一下'))return;
    if(++waiting<60)return;
    IDS.forEach((id,i)=>{
      const x=w.groups.get(id).getObjectByName('head').position.x;
      range[i]=[Math.min(range[i][0],x),Math.max(range[i][1],x)];
    });
  });
  const [maji,sara]=range.map(([a,b])=>b-a);
  assert.ok(maji>2&&sara<1,'瑪吉 '+maji+' 莎拉 '+sara);
});

test('合照 takes one picture, holds it, saves nothing',{skip},()=>{
  const w=world();let held=0;
  w.games.start('photo',{dogs:IDS,ticket:ticket()});
  finish(w,frozen=>{if(frozen)held+=1/30;});
  assert.equal(w.shots,1);
  assert.ok(held>1.4&&held<2.5,'held '+held);
});

test('it first waits for a workout, the TV or bed to be put away, and ends on 結束 with the dogs free',{skip},()=>{
  const w=world({settling:3}),t=ticket();
  w.games.start('shake',{dogs:IDS,ticket:t});
  assert.equal(w.released,1);
  for(let i=0;i<60;i++)w.tick();
  assert.equal(w.owner.x,905,'not walking while he is still getting up');
  for(let i=0;i<150;i++)w.tick();
  assert.notEqual(w.owner.x,905);
  t.stop();
  assert.equal(w.games.active,false);
  assert.ok(w.poses.every(p=>!p.token));
  w.tick();
});

test('broken off by a workout, the next game still waits for him to finish it',{skip},()=>{
  const holding={},w=world({holding}),first=ticket();
  w.games.start('shake',{dogs:IDS,ticket:first});
  for(let i=0;i<60;i++)w.tick();
  Object.assign(holding,{workout:true,for:3});w.tick();
  assert.equal(first.state,'fail',first.detail);
  const next=ticket();
  assert.equal(w.games.start('shake',{dogs:IDS,ticket:next}),'');
  finish(w);
  assert.equal(next.state,'done',next.detail);
});

test('a reason is given when it cannot start, and nothing ever starts by itself (also at night)',{skip},()=>{
  const w=world();
  w.groups.get(IDS[1]).visible=false;
  assert.equal(w.games.start('shake',{dogs:IDS}),'狗狗目前不在場');
  for(let i=0;i<300;i++)w.tick();
  assert.equal(w.games.active,false);
});

test('hiding places are inside the living room',()=>{
  for(const p of PLACES)assert.ok(p.x>640&&p.x<920&&p.y>75&&p.y<370);
  assert.ok(KNEEL.x>640&&KNEEL.x<920);
});

test('voice: each game for one named dog, both, and 結束 ends it',()=>{
  for(const [said,kind,dog] of [['瑪吉握手','shake',0],['莎拉握個手','shake',1],['瑪吉等一下','wait',0],['兩隻狗等待','wait',2],
    ['藏零食','hide',2],['瑪吉藏零食','hide',0],['合照','photo',2],['跟莎拉拍張照','photo',1],['收玩具','toys',2]]){
    const step=parse(said).steps?.[0];
    assert.ok(step,said);assert.equal(step.kind,kind,said);assert.equal(step.dog,dog,said);
  }
  assert.equal(parse('結束').steps[0].kind,'stop');
  assert.equal(parse('整理客廳').steps[0].kind,'tidy','the house chore keeps its own word');
  assert.ok(!parse('等一下').steps,'said to a person it runs nothing');
});

test('from a workout or TV he finishes that first; from sleep time the dogs are woken only when asked',{skip},()=>{
  for(const [name,holding,state] of [['workout',{workout:true,for:3},'stand'],['TV',{busy:'生活',for:3},'stand'],['sleep',{for:0},'sleep']]){
    const w=world({holding,state}),t=ticket();
    assert.equal(w.games.start('shake',{dogs:IDS,ticket:t}),'',name);
    for(let i=0;i<60;i++)w.tick();
    if(name!=='sleep')assert.equal(w.owner.x,905,name+': not walking yet');
    finish(w);
    assert.equal(t.state,'done',name+' '+t.detail);
  }
});

test('the games make no bark, and nothing but his command starts one (night rule)',async()=>{
  const source=await (await import('node:fs/promises')).readFile(new URL('./dog_games.js',import.meta.url),'utf8');
  assert.doesNotMatch(source,/bark\(|\.play\(\)|new Audio|voice\.|setInterval/);
});

test('「等一下」 with no name asks both dogs only when they are near and nothing is going on',()=>{
  const near=IDS.map((id,i)=>({id,x:100+i*40,y:100})),groups=new Map();
  const state=(over={})=>({fpv:{playOwner:{x:100,y:150}},brain:{poses:near},groups,busy:false,...over});
  assert.deepEqual(bareWait('等一下',state()).steps[0],{kind:'wait',dog:2,label:'兩隻狗 → 等一下'});
  assert.equal(bareWait('瑪吉等一下',state()),null,'named goes through the grammar');
  for(const over of [{busy:true},{fpv:{playOwner:{x:100,y:150},workoutState:'running'}},{fpv:{playOwner:{x:100,y:150},ownerActivity:{}}},
    {brain:{poses:near.map(p=>({...p,x:900}))}},{brain:{poses:near,guiding:true}}])
    assert.equal(bareWait('等一下',state(over)),null);
});

test('cancelling a game while he is walking stops the walk',{skip},()=>{
  const w=world(),t=ticket();
  w.games.start('wait',{dogs:[IDS[0]],ticket:t});
  for(let i=0;i<600&&!w.walking;i++)w.tick();
  assert.ok(w.walking,'he set off');
  w.games.cancel();
  assert.ok(!w.walking&&w.halted>0,'still walking after the game was cancelled');
});

test('every game asked for at 22:30 and 02:00 runs to the end (owner 12/25)',{skip},t=>{
  for(const hour of [22.5,2]){
    t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,11,25)+(hour-8)*3600000});
    for(const game of Object.keys(GAMES)){
      const w=world(),k=ticket();
      assert.equal(w.games.start(game,{dogs:IDS,ticket:k}),'',game+' at '+hour);
      finish(w);
      assert.equal(k.state,'done',game+' at '+hour+' '+k.detail);
    }
    t.mock.timers.reset();
  }
});
