import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay,petShot} from './dog_play.js';
import {windowFan} from './living_finish.js';
import {BALL_RADIUS} from './dog_jaw.js';

function setup(){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(m,[...m.furniture,windowFan]),game=createDogPlay();
  const advance=(t,p=null,enabled=true)=>{
    for(let i=0;i<t;i++){brain.update(.04);game.tick(.04,brain,p,enabled);}
  };
  return {brain,game,advance};
}
test('dogs take turns fetching and bringing the ball to the player on clear floor',()=>{
  const {game,brain,advance}=setup();
  for(const id of ['狗-1','狗-2']){
    assert.ok(game.start(brain,null));assert.equal(game.lead,id);
    const phases=new Set();
    for(let i=0;i<500&&game.phase;i++){
      phases.add(game.phase);advance(1);
      const grip=game.pose(id)?.ballGrip??0;
      assert.ok(grip>=0&&grip<=1);
      if(game.phase==='carry')assert.equal(grip,1);
      const ball=game.ball();
      if(!ball)continue;
      assert.ok(ball.height>=BALL_RADIUS-.01);
      if(game.phase==='carry')assert.equal(ball.weight,1);
      if(game.phase==='throw'){
        const cell=brain.playPoint(ball);
        assert.ok(Math.hypot(cell.x-ball.x,cell.y-ball.y)<15);
      }
    }
    assert.deepEqual([...phases],['come','tease','ready','throw','pick','carry','give','pet']);
    assert.equal(game.phase,'');assert.equal(game.ball(),null);
  }
});
test('a greeting lets the player pet one dog and walk away',()=>{
  const {game,brain,advance}=setup(),p={x:840,y:340,yaw:0};
  advance(200,p);assert.equal(game.phase,'call');
  assert.ok(game.start(brain,p,'pet'));advance(65,p);
  assert.equal(game.phase,'pet');
  const lead=brain.poses.find(d=>d.id===game.lead);
  assert.equal(lead.speed,0);assert.equal(game.pose(lead.id).mood,'pet');
  assert.notEqual(game.pose(brain.poses.find(d=>d!==lead).id)?.mood,'pet');
  advance(1,{...p,x:700});assert.equal(game.phase,'');
  assert.ok(!game.start(brain,{...p,x:460},'fetch'));
});
test('a close touch first moves her to arm\'s length, pets only her and lets the other wait',()=>{
  const {game,brain,advance}=setup(),p={x:830,y:300,yaw:-Math.PI/2};
  const put=(id,to)=>{brain.playMove(id,to,120);advance(120);brain.playHold(id,0,'stand');};
  put('狗-2',{x:780,y:350});put('狗-1',{x:790,y:300});
  assert.ok(game.start(brain,p,'touch',()=>true,'狗-1'));
  assert.equal(game.phase,'come');assert.ok(game.petting);
  advance(90,p);assert.equal(game.phase,'pet');
  const [a,b]=brain.poses;
  assert.ok(Math.abs(Math.hypot(a.x-p.x,a.y-p.y)-66)<10,'she sits where his hand reaches');
  assert.equal(game.pose('狗-1').mood,'pet');assert.notEqual(game.pose('狗-2')?.mood,'pet');
  assert.ok(Math.hypot(b.x-p.x,b.y-p.y)>50,'the other stays out from under him');
  advance(40,p);assert.equal(game.phase,'pet','long enough to lift the hand before he stands');
  advance(110,p);assert.equal(game.phase,'');   // three strokes take 6.4 s (was 4.8)
});
test('the petting side view keeps off walls and gives up when boxed in',()=>{
  const owner={x:830,y:300},dog={x:764,y:300};
  const open=petShot(owner,dog);
  assert.ok(open.eye.z<owner.y-100,'from his right side when facing -x');
  const walled=petShot(owner,dog,(aim,dx,dz)=>dz<0?.2:1);
  assert.ok(walled.eye.z>owner.y,'the other side');
  assert.equal(petShot(owner,dog,()=>.3),null);
});
test('navigation, guide and pause preempt play without stale ball or target',()=>{
  const {game,brain,advance}=setup();
  game.start(brain,null);for(let i=0;i<400&&game.phase!=='throw';i++)advance(1);assert.ok(game.ball());
  brain.pauseDog('狗-1');advance(2);assert.equal(game.ball(),null);
  assert.equal(brain.poses[0].state,'stand');assert.equal(brain.poses[0].speed,0);
  brain.resumeDog('狗-1');game.start(brain,null);advance(10,null,false);
  assert.equal(game.phase,'');assert.ok(!brain.isPlaying('狗-2'));
  assert.equal(game.start(brain,null,'fetch',()=>false),false);
  game.automatic=false;advance(600);assert.equal(game.phase,'');
});
test('starting a guided walk mid-throw releases both dogs and keeps the guide route',()=>{
  const {game,brain,advance}=setup();
  assert.ok(game.start(brain,null));for(let i=0;i<400&&game.phase!=='throw';i++)advance(1);assert.ok(game.ball());
  const id='狗-2',p=brain.poses.find(d=>d.id===id),start={x:p.x,y:p.y};
  const end={x:start.x-45,y:start.y};
  assert.ok(brain.setGuideRoute(id,[start,end],45));
  advance(10);
  assert.equal(game.phase,'');assert.equal(game.ball(),null);
  assert.ok(brain.poses.every(d=>!brain.isPlaying(d.id)));
  assert.ok(brain.setGuideProgress(id,45));
  assert.ok(p.x<start.x);
});

test('idle dog initiates a handoff before the first throw, then returns the ball',()=>{
  const {game,advance}=setup(),seen=new Set();
  for(let i=0;i<1600;i++){
    advance(1);
    if(game.phase)seen.add(game.phase);
    if(game.phase==='invite')assert.equal(game.ball().weight,0);
    if(game.phase==='carry')assert.equal(game.ball().weight,1);
    if(seen.has('pet'))break;
  }
  assert.deepEqual([...seen],['invite','pick','carry','give','tease','ready','throw','lift','pet']);
});

test('guide cancels invitation and blocks autonomous play for the whole route',()=>{
  const {brain,game,advance}=setup();
  assert.ok(game.start(brain,null,'invite'));
  const p=brain.poses[0];
  brain.setGuideRoute(p.id,[{x:p.x,y:p.y},{x:p.x+10,y:p.y}],0);
  advance(700);
  assert.ok(brain.guiding);assert.equal(game.phase,'');assert.equal(game.ball(),null);
  assert.ok(brain.poses.every(p=>!p.role));
  assert.equal(game.start(brain,null,'invite'),false);
  brain.setGuideRoute(p.id,null);brain.resumeDog(p.id);
  assert.ok(game.start(brain,null,'invite'));
});
test('the dog that waits is moved off the spot where the petted one sits',()=>{
  const {game,brain,advance}=setup(),p={x:830,y:300,yaw:-Math.PI/2};
  const put=(id,to)=>{brain.playMove(id,to,120);advance(120);brain.playHold(id,0,'stand');};
  put('狗-1',{x:764,y:300});put('狗-2',{x:764,y:300});
  brain.setLivingRoom({life:true,needs:true,hour:12,owner:p});
  assert.ok(game.start(brain,p,'touch',()=>true,'狗-1'));
  advance(100,p);assert.equal(game.phase,'pet');
  const [a,b]=brain.poses;
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>45,`apart: ${a.x},${a.y} ${b.x},${b.y}`);
  assert.notEqual(game.pose(b.id)?.mood,'pet');
});

test('kneeling and stroke corridor clear the rotated coffee table and daybed',()=>{
  const {brain}=setup();
  assert.equal(brain.petClear({x:830,y:300},{x:764,y:300}),true);
  assert.equal(brain.petClear({x:735,y:246},{x:735,y:180}),false);
  assert.equal(brain.petClear({x:817,y:275},{x:845,y:215}),false);
});

test('the spectator clears the narrow TV fetch lane for the returning dog',()=>{
  const {brain,game,advance}=setup(),owner={x:784,y:176,yaw:-Math.PI/2};
  assert.ok(game.start(brain,owner,'fetch'));
  const phases=new Set();
  for(let i=0;i<600&&game.phase;i++){phases.add(game.phase);advance(1,owner);}
  assert.ok(phases.has('give'),[...phases].join(' '));
});
test('a step of walking ends the petting before he can slide along in the crouch',()=>{
  const {game,brain,advance}=setup(),p={x:830,y:300,yaw:-Math.PI/2};
  brain.playMove('狗-1',{x:764,y:300},120);advance(120);brain.playHold('狗-1',0,'stand');
  assert.ok(game.start(brain,p,'touch',()=>true,'狗-1'));
  advance(100,p);assert.equal(game.phase,'pet');
  advance(1,{...p,x:p.x+1});assert.equal(game.phase,'pet','a settling centimetre is not a walk');
  advance(1,{...p,x:p.x+4});assert.equal(game.phase,'');
});
test('after taking the ball he is already down to stroke her; a stroke asked for by itself starts standing',()=>{
  const {game,brain,advance}=setup();
  assert.ok(game.start(brain,null));
  let knelt=false,give=0;
  for(let i=0;i<500&&game.phase;i++){
    if(game.phase==='give'){give=Math.max(give,game.age);assert.equal(game.knelt,false);}
    if(game.phase==='pet')knelt=game.knelt;
    advance(1);
  }
  assert.ok(give>1.6,'time to go down on a knee before the ball is let go');
  assert.equal(knelt,true);assert.equal(game.knelt,false,'forgotten once the game is over');
});

test('when the second dog cannot be sent, the first is let go too',()=>{
  const {brain,game}=setup();let sent=0;
  // The real brain, with no way for the second one.
  const stuck=Object.create(brain,{playMove:{value:(...args)=>++sent<2&&brain.playMove(...args)},poses:{get:()=>brain.poses}});
  assert.equal(game.start(stuck,{x:840,y:340,yaw:0},'fetch'),false);
  assert.equal(sent,2);
  for(const id of ['狗-1','狗-2'])assert.ok(!brain.isPlaying(id),id+' left held');
});

test('wherever she sits, he turns until she is in front of him, a little to the petting hand',async()=>{
  const {faceDog}=await import('./dog_play.js');
  const owner={x:780,y:220};
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,dog={x:owner.x+60*Math.cos(a),y:owner.y+60*Math.sin(a)},yaw=faceDog(owner,dog);
    // His front is (sin yaw, -cos yaw), his right (cos yaw, sin yaw).
    const ahead=Math.cos(a)*Math.sin(yaw)-Math.sin(a)*Math.cos(yaw),right=Math.cos(a)*Math.cos(yaw)+Math.sin(a)*Math.sin(yaw);
    assert.ok(ahead>Math.cos(25*Math.PI/180)&&right>0);
  }
});
test('called to be stroked, the picture is told so from the first word, before any game',()=>{
  const src=readFileSync(new URL('./dog_play.js',import.meta.url),'utf8'),nl=readFileSync(new URL('./nl_actions.js',import.meta.url),'utf8');
  assert.match(src,/const due=calling\?\.pet&&!phase&&!actor\?calling\.id:null;/);
  assert.match(nl,/play\.attend\?\.\(ids\[queue\[0\]\],\(\)=>ticket\.state==='running',true\)/);
});
test('beside the table and the daybed she is sat where he has room to go down, wherever he faces',()=>{
  let spots=0;
  for(const [x,y] of [[700,300],[780,330],[760,350],[840,340]])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const id of ['狗-1','狗-2']){
    const {game,brain,advance}=setup(),p={x,y,yaw};
    const goal=brain.petSpot(p,{x:x+Math.sin(yaw)*55,y:y-Math.cos(yaw)*55},66);
    assert.ok(goal,`a place at ${x},${y}`);assert.ok(brain.petClear(p,goal));
    brain.playMove(id,goal,120);for(let i=0;i<400&&!brain.poses.find(d=>d.id===id).playArrived;i++)brain.update(.04);
    assert.ok(game.start(brain,p,'touch',()=>true,id),`starts at ${x},${y} facing ${yaw.toFixed(1)}`);
    for(let i=0;i<150&&game.phase!=='pet';i++)advance(1,p);
    assert.equal(game.phase,'pet');spots++;
  }
  assert.equal(spots,32);
  const {brain}=setup();
  assert.equal(brain.petSpot({x:840,y:280},{x:840,y:225},66),null);   // against the daybed: he goes where there is room
});
test('the status names the dog he pets, not the one the button stands beside',async()=>{
  const {playName}=await import('./dog_play.js');
  assert.equal(playName('touch',{textContent:'摸摸瑪吉'}),'摸摸頭');
  assert.equal(playName('search',{textContent:'找玩具'}),'找球球');
  assert.equal(playName('fetch',{textContent:'丟球'}),'丟球');
});
