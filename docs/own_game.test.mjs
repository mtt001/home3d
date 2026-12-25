// A game he began by himself (the opening, life mode) is over when he is sent elsewhere: nothing red is left
// on the screen. One that was asked for still says why it stopped.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogBrain} from './dog_brain.js';
import {installDogPlay} from './dog_play.js';
import {wanderPlay} from './nl_actions.js';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const element=()=>{
  const found=new Map(),el={style:{},dataset:{},hidden:false,textContent:'',value:'',classList:{add(){},remove(){},toggle(){}},
    append(){},prepend(){},setAttribute(){},getAttribute:()=>null,addEventListener(){},
    querySelector(s){if(!found.has(s))found.set(s,element());return found.get(s);},querySelectorAll:()=>[]};
  return el;
};
async function playing(){
  const T=await import(pathToFileURL(three));
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(M,M.furniture);
  const button=element();button.dataset.play='fetch';button.textContent='丟球';
  const ui=element();ui.querySelectorAll=()=>[button];
  let made=0;
  globalThis.document={createElement:()=>made++?element():ui,body:element(),querySelector:()=>null,addEventListener(){}};
  globalThis.window={addEventListener(){},dispatchEvent(){}};
  const fpv={active:true,playOwner:{x:840,y:340,yaw:0},playHand:null,setPlayActor(){},planPlayWalk:()=>[]};
  const host=element();host.querySelector=()=>null;
  const play=installDogPlay({T,host,scene:{add(){}},groups:new Map([['狗-1',{visible:true}],['狗-2',{visible:true}]]),
    cx:0,cy:0,fpv,context:()=>({brain,enabled:true}),toast(){}});
  return {play,fpv,brain,who:ui.querySelector('section').querySelector('select')};
}
const done=()=>{delete globalThis.document;delete globalThis.window;};

test('broken off: his own game just ends, an asked one says why',{skip:!three},async()=>{
  for(const own of [true,false]){
    const h=await playing(),ticket=h.play.runCommand('fetch','狗-1');
    assert.equal(ticket.state,'running',ticket.detail);ticket.own=own;
    h.fpv.playOwner={x:200,y:600,yaw:0};h.play.tick(.04);   // out of the living room
    assert.equal(ticket.state,own?'done':'fail');done();
  }
});
test('dropOwn gives way at once and leaves an asked game alone',{skip:!three},async()=>{
  const h=await playing(),ticket=h.play.runCommand('fetch','狗-1');
  h.play.dropOwn();assert.equal(ticket.state,'running');assert.ok(h.play.game.phase);
  ticket.own=true;h.play.dropOwn();
  assert.equal(ticket.state,'done');assert.equal(h.play.game.phase,'');done();
});

test('the wander play marks its own game, drops it and does not throw again',()=>{
  const game={state:'running',lane:'play'};let thrown=0,dropped=0;
  const ctx={allowed:()=>true,fpv:{playOwner:{x:840,y:340}},
    play:{game:{phase:''},runCommand(){thrown++;return game;},dropOwn(){dropped++;game.state='done';}}};
  const w=wanderPlay(ctx,()=>0);
  assert.ok(w.start());assert.equal(game.own,true);
  w.drop();assert.equal(dropped,1);
  assert.equal(w.busy(),false);assert.equal(thrown,1);
  // Broken off by something else (叫過來 ends the game): no new throw over it either.
  game.state='running';assert.ok(w.start());game.state='done';game.interrupted=true;
  assert.equal(w.busy(),false);assert.equal(thrown,2);
});

test('told to stroke one dog, the menu\'s own choice of dog stays',{skip:!three},async()=>{
  const h=await playing();
  h.play.canTouch('狗-1');assert.equal(h.who.value,'');
  h.play.runCommand('touch','狗-1');assert.equal(h.who.value,'');
  done();
});
