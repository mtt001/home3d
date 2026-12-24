// A wait on the dogs is timed by the frames that move them: a hidden page times nobody out.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dogCome,pictureDeadline} from './nl_actions.js';

test('pictureDeadline counts frames, a tenth of a second at most each',()=>{
  let next;
  const late=pictureDeadline(300,f=>{next=f;});
  const frame=t=>{const f=next;next=null;f?.(t);};
  frame(1000);frame(60000);           // a minute hidden counts as one frame
  assert.equal(late(),false);
  frame(60100);frame(60200);
  assert.equal(late(),true);
});

test('叫過來 does not give up while the page stands still',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const had=globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame=()=>0;          // no frame comes: the page is hidden
  try{
    const held=new Map();
    const brain={poses:[{id:'狗-1',x:0,y:0,playArrived:false}],
      playMove(id,p,v,token){held.set(token,id);return true;},playEnd(tk){held.delete(tk);},
      ownsMove:tk=>held.has(tk),playTrick:()=>null};
    const ticket={state:'running',progress(){},done(){this.state='done';},fail(why){this.state='fail';this.why=why;}};
    dogCome({kind:'call',dog:0},{brain:()=>brain,fpv:{playOwner:{x:100,y:100,yaw:0}}},ticket);
    for(let i=0;i<400;i++)t.mock.timers.tick(100);
    assert.equal(ticket.state,'running',ticket.why);
    ticket.stop();
  }finally{globalThis.requestAnimationFrame=had;}
});
