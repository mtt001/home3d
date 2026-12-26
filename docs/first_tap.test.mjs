import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Only the first-tap part of installRest, with a small stand-in for the page.
const source=readFileSync(new URL('./indoor_ui.js',import.meta.url),'utf8');
const part=source.slice(source.indexOf('  let tap=null,due=null,clicked=null;'),source.indexOf('  // A sleeping sheet must not'));
function page({rest=true,sleep=false}={}){
  const on={},tasks=[];let now=0,clicks=0,under;
  const button={contains:n=>n===button,closest:()=>button,click(){clicks++;}},floor={closest:()=>null};
  under=button;
  vm.runInNewContext(part,{Math,setTimeout:f=>tasks.push(f),performance:{now:()=>now},document:{elementFromPoint:()=>under},
    window:{addEventListener:(type,f)=>{on[type]=f;}},
    stage:{hasAttribute:()=>rest,classList:{contains:()=>sleep},contains:()=>true}});
  const event=(target,more)=>({target,pointerType:'touch',isPrimary:true,pointerId:1,clientX:0,clientY:0,...more});
  return {button,floor,clicks:()=>{tasks.splice(0).forEach(f=>f());return clicks;},later(ms){now+=ms;},over(n){under=n;},
    down:(target=button,more)=>on.pointerdown(event(target,more)),up:more=>on.pointerup(event(button,more)),
    cancel:()=>on.pointercancel(),
    native(isTrusted=true){let stopped=false;on.click({isTrusted,target:button,preventDefault(){},stopImmediatePropagation(){stopped=true;}});return stopped;}};
}
test('one tap on a faded bar clicks once, also when the browser sends its own click',()=>{
  for(const state of [{rest:true},{rest:false,sleep:true}]){
    const p=page(state);p.down();p.up();assert.equal(p.clicks(),1);
    p.later(50);assert.equal(p.native(),true);assert.equal(p.native(),false,'the next click is a new one');
  }
});
test('a button that acts on the lift itself, or whose own click came first, is not clicked again',()=>{
  const own=page();own.down();own.up({defaultPrevented:true});assert.equal(own.clicks(),0);
  const first=page();first.down();first.up();assert.equal(first.native(),false);assert.equal(first.clicks(),0);
});
test('the toy buttons act on the press, so they refuse the added click',()=>{
  const toys=readFileSync(new URL('./dog_toy_view.js',import.meta.url),'utf8');
  for(const name of ['ballBtn','ropeBtn']){
    const at=toys.indexOf(name+'.onpointerup=e=>');assert.ok(at>0,name);
    assert.match(toys.slice(at,toys.indexOf('};',at)),/e\?\.preventDefault|e\.preventDefault/,name);
  }
});
test('a later click is not swallowed',()=>{
  const p=page();p.down();p.up();p.clicks();p.later(800);assert.equal(p.native(),false);
});
test('awake controls, a mouse, the floor, a drag, a scroll and a covered button are left alone',()=>{
  const cases=[p=>{p.down();p.up();},p=>{p.down(p.button,{pointerType:'mouse'});p.up();},p=>{p.down(p.floor);p.up();},
    p=>{p.down();p.up({clientX:20});},p=>{p.down();p.cancel();p.up();},p=>{p.down();p.later(600);p.up();},p=>{p.down();p.over(p.floor);p.up();}];
  cases.forEach((run,i)=>{const p=page({rest:i>0});run(p);assert.equal(p.clicks(),0,'case '+i);assert.equal(p.native(),false);});
});
