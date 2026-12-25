import test from 'node:test';
import assert from 'node:assert/strict';
import {afterFirstPicture,demand,ask,commandStandIn,studioStandIn} from './later.js';

const tick=()=>new Promise(r=>setTimeout(r));
function held(){let release,fail;const promise=new Promise((a,b)=>{release=a;fail=b;});return {promise,release,fail};}

test('a request made before the module has arrived runs after it arrives, and the module loads once',async()=>{
  const gate=held(),said=[],ran=[];let loads=0;
  const need=demand(()=>{loads++;return gate.promise;});
  const first=ask(need,'指令',t=>said.push(t),m=>ran.push(m+' 1'));
  const second=ask(need,'指令',t=>said.push(t),m=>ran.push(m+' 2'));
  await tick();assert.deepEqual(ran,[]);assert.equal(said[0],'指令準備中…');
  gate.release('code');await Promise.all([first,second]);
  assert.deepEqual(ran,['code 1','code 2']);assert.equal(loads,1);assert.equal(need.ready,true);
});

test('a failed load says so and is tried again at the next request',async()=>{
  const said=[],ran=[];let loads=0;
  const need=demand(async()=>{loads++;if(loads===1)throw Error('offline');return loads===2?null:'code';});
  const warn=console.warn;console.warn=()=>{};
  try{
    for(let i=0;i<3;i++)await ask(need,'指令',t=>said.push(t),()=>ran.push(i));
  }finally{console.warn=warn;}
  assert.equal(loads,3);assert.deepEqual(ran,[2]);
  assert.equal(said.filter(t=>t==='指令載入失敗，請檢查網路後再按一次；仍不行請按 ⟳ 重新載入').length,2);
});

test('the wait for the first picture ends when it is drawn, or at once if it already is',async()=>{
  const idle=fn=>fn();
  await afterFirstPicture({dataset:{home3dDrawn:'true'}},{idle});
  const root={dataset:{}};let notify,ended=false;
  class Observer{constructor(fn){notify=fn;}observe(){}disconnect(){}}
  const wait=afterFirstPicture(root,{idle,Observer}).then(()=>{ended=true;});
  await tick();assert.equal(ended,false);
  root.dataset.home3dDrawn='true';notify();await wait;assert.equal(ended,true);
});

// Just enough of a page for the stand-ins.
function page(search=''){
  const keys=new Set(),nodes=[];
  const node=()=>({attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v;},remove(){nodes.splice(nodes.indexOf(this),1);},
    click(){this.onclick?.();}});
  const last={before:n=>nodes.push(n)};
  const nav={lastElementChild:last};
  const place={append:n=>nodes.push(n),querySelectorAll:()=>nodes};
  const stage={querySelector:s=>s==='.home-dock nav'?nav:place};
  const win={location:{search},addEventListener:(t,fn)=>keys.add(fn),removeEventListener:(t,fn)=>keys.delete(fn)};
  const doc={createElement:node,querySelector:()=>nodes.find(n=>n.attributes['aria-controls']==='nlPanel')};
  return {keys,nodes,node,stage,win,doc};
}

test('指令, a menu activity and a spoken line asked early are all done by nl_command.js once it is in',async()=>{
  const p=page(),gate=held(),ran=[],ctx={stage:p.stage};
  let away;
  const need=demand(async()=>{
    await gate.promise;away();
    const real=p.node();real.setAttribute('aria-controls','nlPanel');real.onclick=()=>ran.push('panel');p.nodes.push(real);
    ctx.runActivity=t=>ran.push('run '+t);p.win.__heard=t=>ran.push('heard '+t);
    return true;
  });
  away=commandStandIn({ctx,need,say:()=>{},doc:p.doc,win:p.win});
  assert.equal(p.nodes.length,1);assert.equal(p.keys.size,3);
  p.nodes[0].click();ctx.runActivity('喝咖啡');p.win.__heard('開燈');
  await tick();assert.deepEqual(ran,[]);
  gate.release();await tick();await tick();
  assert.deepEqual(ran,['panel','run 喝咖啡','heard 開燈']);
  assert.equal(p.nodes.length,1,'the stand-in is gone');assert.equal(p.keys.size,0);
});

test('commands=off gets no stand-in',()=>{
  const p=page('?commands=off'),ctx={stage:p.stage};
  commandStandIn({ctx,need:demand(()=>true),say:()=>{},doc:p.doc,win:p.win});
  assert.equal(p.nodes.length,0);assert.equal(ctx.runActivity,undefined);
});

test('導演模式 asked before the studio has arrived opens it after',async()=>{
  const p=page(),gate=held(),opened=[];
  let away;
  const need=demand(async()=>{await gate.promise;away();p.stage.openDirector=c=>opened.push(c);return true;});
  away=studioStandIn({stage:p.stage,need,say:()=>{},doc:p.doc});
  p.stage.openDirector('ctx');await tick();assert.deepEqual(opened,[]);
  gate.release();await tick();await tick();
  assert.deepEqual(opened,['ctx']);assert.equal(p.nodes.length,0);
});

test('「散步」 waits for the walk: the page never reads the late player once, at start',async()=>{
  const {readFileSync}=await import('node:fs');
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/walk:worldModule\?\(ticket,options\)=>needJourney\(\)\.then/);
  assert.doesNotMatch(html,/walk:journeyPlayer\?\./);
});

test('two early taps on 📷 攝影 start the studio once; a tap after a failed load tries again',async()=>{
  const p=page(),gate=held();let away,fails=true,started=0;
  const need=demand(async()=>{
    if(fails){fails=false;return null;}
    await gate.promise;away();
    const real=p.node();real.textContent='📷 攝影';real.onclick=()=>started++;p.nodes.push(real);
    return true;
  });
  away=studioStandIn({stage:p.stage,need,say:()=>{},doc:p.doc});
  const stand=p.nodes[0];
  stand.click();await tick();await tick();assert.equal(started,0);
  stand.click();stand.click();gate.release();await tick();await tick();
  assert.equal(started,1);
});
