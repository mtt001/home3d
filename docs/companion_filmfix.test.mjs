// The film, 看這一刻 and 導演模式 through the real parser, dispatcher and scene names.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnactor,activities as recorded} from './companion_journal.js';
import {cueShot,shotActivity} from './director.js';
import {createDirectorState} from './director_state.js';
import {activities} from './activity_panel.js';
import {understand} from './companion.js';
import {dispatch} from './nl_actions.js';
import {command} from './command_feedback.js';
import {storyDay} from './owner_life.js';
import {isDaily} from './life_daily.js';

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const NOON=Date.parse('2026-12-24T04:00:00Z');   // 12:00 in Taipei

// A home that does what it is told, under the names the real scenes go by.
function home({sitting=false,out=false}={}){
  const state={out,scene:null,phase:null,move:null,poses:[{id:'狗-1',state:'stand',x:800,y:300,playArrived:true},{id:'狗-2',state:'stand',x:860,y:300,playArrived:true}],log:[]};
  const scene=id=>{
    assert.ok(isDaily(id)||storyDay.some(row=>row[1]===id),'no scene called '+id);
    state.scene=id;state.move=null;
  };
  const fpv={active:true,playOwner:{x:840,y:340},playBlocked:false,
    get ownerActivity(){return state.scene?{id:state.scene,t:1}:null;},
    get workoutState(){return state.move?{move:state.move}:null;},
    cameraBlock:()=>'',setActive(){},openLife:()=>true,walkOwner:()=>()=>{},stopOwner(){state.scene=null;},
    startScene(id,label){return command('scene-'+id,label,t=>{scene(id);t.done();});},
    runOwnerCommand(kind){return command(kind,kind,t=>{if(kind==='tv')scene('tv');else state.move='march';t.done();});},
    chooseExercise(id){return command(id,id,t=>{state.move=id;t.done();});}};
  const brain={poses:state.poses,guiding:false,
    playMove:()=>({}),ownsMove:()=>true,isPlaying:()=>true,playHold:(id,h,pose)=>{const d=state.poses.find(p=>p.id===id);d.state=pose||'stand';return true;},playEnd(){},
    playTrick(id,trick){const d=state.poses.find(p=>p.id===id);d.state=trick;return {};},pauseDog(){},resumeDog(){},playPoint:p=>p};
  const play={game:{get phase(){return state.phase;},stop(){}},canTouch:()=>true,attend(){},
    runCommand(kind){return command(kind,kind,t=>{
      // From a seat the dogs' meal is refused: he has to get up.
      if(sitting)return t.fail('請先起身');
      state.phase={meal:'supper',touch:'pet',pet:'pet'}[kind]??'throw';
      t.done();
    });}};
  const ctx={fpv,play,allowed:()=>true,brain:()=>brain,visible:()=>true,stage:{dataset:{}},dogs:()=>state.poses};
  ctx.runActivity=text=>{
    state.log.push(text);
    if(/散步/.test(text))return command(text,text,t=>{state.out=true;t.done();});
    const step=understand(text).steps?.[0];
    assert.ok(step,'not understood: '+text);
    const run=dispatch(step,ctx);
    return run?.ticket??run;
  };
  const doc={body:{classList:{contains:()=>state.out}},querySelector:()=>({click(){state.log.push('結束散步');state.out=false;}})};
  const camera={id:'living',pick(v){this.id=v;return '';}};
  return {state,ctx,doc,camera};
}
async function until(ready){for(let i=0;i<40&&!ready();i++)await wait(100);return ready();}

// Every command the journal can write down, taken from the journal itself.
const written=()=>{
  const rows=[recorded({walking:true}),recorded({move:'jog'}),recorded({toy:true}),
    ...['tv','desk','cook','read','coffee','drink','balcony','music','phone','pad','sleep'].map(owner=>recorded({owner})),
    ...['狗-1','狗-2'].flatMap(lead=>[recorded({phase:'throw',lead}),recorded({poses:[{id:lead,state:'down'}]})])];
  return [...new Map(rows.flat().map(([,kind,,cmd])=>[kind+cmd,{kind,command:cmd}])).values()];
};

test('every kind of highlight starts and is seen to be on, with no notice',async()=>{
  const failed=[];
  for(const entry of written()){
    const h=home(),film=createEnactor(h.ctx,{camera:h.camera,doc:h.doc,now:()=>NOON}),notes=[];
    const ready=film.enact(entry,m=>notes.push(m));
    // 喝咖啡 is brewing first.
    const on=ready&&await until(ready);
    if(!on||notes.length)failed.push(entry.command+' '+(notes.join()||'never ready'));
  }
  assert.deepEqual(failed,[]);
});

test('a frame indoors during a walk comes home first; the film ends the walk it started',async()=>{
  const h=home(),film=createEnactor(h.ctx,{camera:h.camera,doc:h.doc,now:()=>NOON});
  assert.ok(await until(film.enact({kind:'walk',command:'散步'},()=>{})));
  assert.equal(h.state.out,true);
  assert.ok(await until(film.enact({kind:'life',command:'看電視'},()=>{})));
  assert.deepEqual(h.state.log,['散步','結束散步','看電視']);
  await until(film.enact({kind:'walk',command:'散步'},()=>{}));
  film.stop();
  assert.equal(h.state.out,false);
  // A walk he was already on is his own.
  const own=home({out:true}),again=createEnactor(own.ctx,{camera:own.camera,doc:own.doc,now:()=>NOON});
  await until(again.enact({kind:'walk',command:'散步'},()=>{}));
  again.stop();
  assert.equal(own.state.out,true);
});

test('stopping puts the camera back; a recorded 自動 stays 自動; his own later choice is kept',async()=>{
  const h=home(),film=createEnactor(h.ctx,{camera:h.camera,doc:h.doc,now:()=>NOON});
  await until(film.enact({kind:'life',command:'看書',view:{choice:'auto'}},()=>{}));
  assert.equal(h.camera.id,'auto');
  await until(film.enact({kind:'life',command:'喝水'},()=>{}));
  assert.equal(h.camera.id,'family');
  film.stop();
  assert.equal(h.camera.id,'living');
  await until(film.enact({kind:'life',command:'看書'},()=>{}));
  h.camera.pick('maji');film.stop();
  assert.equal(h.camera.id,'maji');
});

async function direct(keys,options){
  const h=home(options),cues=keys.map(key=>({text:activities.find(a=>a.key===key).text??key,shot:'family',dwell:5,key}));
  const player=createDirectorState(item=>{
    const cue=cueShot(activities.find(a=>a.key===item.key),h.ctx);
    return !cue.ticket||cue.ticket.state==='fail'?'skip':cue;
  },{cues});
  const seen=[];
  assert.equal(player.play(),true);
  for(let i=0;i<600&&player.playing;i++){
    const result=player.tick(1,shotActivity(h.ctx));
    if(result&&result!=='waiting'){seen.push(result);if(result==='started')h.state.phase=null;}
    if(result==='waiting')await wait(50);
  }
  return {seen,h};
}

test('every 導演模式 action is recognised as under way, none waits out',async()=>{
  for(const key of ['tv','read','cook','drink','music','coffee','phone','balcony','meal','pet']){
    const {seen}=await direct([key]);
    assert.deepEqual(seen,['started','finished'],key);
  }
});

test('餵飯 while he is busy or seated is served; a refused shot is skipped and the rest goes on',async()=>{
  const h=home({sitting:true});h.state.scene='read';
  assert.equal(cueShot(activities.find(a=>a.key==='meal'),h.ctx).ticket.state,'done');
  assert.equal(h.state.scene,'feed');
  const refused=createDirectorState(item=>item.no?'skip':true,{cues:[{dwell:5},{dwell:5,no:true},{dwell:5}]});
  refused.play();
  assert.equal(refused.tick(5),'next');assert.equal(refused.index,2);assert.equal(refused.tick(5),'finished');
  const none=createDirectorState(()=>'skip',{cues:[{dwell:5},{dwell:5}]});
  assert.equal(none.play(),false);assert.equal(none.state,'editing');
});
