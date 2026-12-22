import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {watchStage} from './perf.js';
import {createQuality,tiers} from './render_quality.js';

test('the stage counts as unseen off screen, on another tab, or behind the walk panel',()=>{
  let report,observed;
  class Observer{constructor(fn){report=fn;}observe(el){observed=el;}}
  const canvas={},cover={hidden:true};
  const seen=watchStage(canvas,{cover,Observer});
  assert.equal(observed,canvas);
  assert.equal(seen(),true,'draws until told otherwise');
  report([{isIntersecting:true},{isIntersecting:false}]);
  assert.equal(seen(),false,'the latest entry wins');
  report([{isIntersecting:true}]);
  assert.equal(seen(),true);
  cover.hidden=false;
  assert.equal(seen(),false);
  assert.equal(watchStage(canvas,{Observer:null})(),true,'without the API it keeps drawing');
});

test('frames that draw nothing do not move the quality tier',()=>{
  const saved=['navigator','location','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  const set=(k,value)=>Object.defineProperty(globalThis,k,{configurable:true,value});
  set('navigator',{maxTouchPoints:5});set('location',{search:''});set('document',{hidden:false});
  try{
    const quality=createQuality({capabilities:{isWebGL2:false},extensions:{has:()=>false}},{shadow:{mapSize:{x:512,set(){}}}},0);
    const panel={setIndoorCap(){}};
    quality.update(true,16,panel);
    assert.equal(quality.tier,tiers[0]);
    for(let i=0;i<2000;i++)quality.update(true,8,panel,false);
    assert.equal(quality.tier,tiers[0]);
    for(let i=0;i<2000;i++)quality.update(true,8,panel);
    assert.equal(quality.tier,tiers[1],'drawn frames still earn the higher tier');
  }finally{
    for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
  }
});

test('the loop skips only the drawing, and always makes the first picture',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/const drawing=stageSeen\(\)\|\|xrPresenting\|\|!!cinema\?\.active\|\|!document\.documentElement\.dataset\.home3dDrawn;/);
  assert.match(html,/else if \(!drawing\)[^\n]*\n\s*else if \(fpv\.lensDogId\)/);
  assert.match(html,/recordRender\(performance\.now\(\),compileHeld\|\|!drawing\)/);
});
