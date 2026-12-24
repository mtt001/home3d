import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {demand,walkPanel} from '../docs/later.js';

const html=await readFile(new URL('../docs/index.html',import.meta.url),'utf8');
const baseURI='https://example.test/home3d/';
function section(start,end) {
  const i=html.indexOf(start), j=html.indexOf(end,i+start.length);
  assert.ok(i>=0 && j>i, 'missing '+start);
  return html.slice(i,j);
}
const declaration=section('async function loadOptional(', 'function toast(msg)');
const message='部分功能載入失敗，可按 ⟳ 重試';

async function simulate(failures) {
  const toasts=[], waits=[], requests=[];
  const load=Function('document','toast','console','return '+declaration)(
    {baseURI}, msg=>toasts.push(msg), {warn(){}});
  const original='./optional.js?theme=night';
  const value=await load(original,async url=>{
    requests.push(url);
    if(requests.length<=failures) throw Error('503');
    return 'loaded';
  },ms=>waits.push(ms));
  assert.equal(requests[0],original);
  assert.equal(new Set(requests).size,requests.length);
  for (const url of requests.slice(1)) {
    const retry=new URL(url,baseURI);
    assert.equal(retry.pathname,'/home3d/optional.js');
    assert.equal(retry.searchParams.get('theme'),'night');
    assert.ok(retry.searchParams.get('retry'));
  }
  assert.ok(waits.every(ms=>ms>0 && ms<1000));
  assert.equal(waits.length,requests.length-1);
  return {value, attempts:requests.length,toasts};
}

for (const failures of [0,1,2,3]) {
  test('optional import with '+failures+' failed requests',async()=>{
    const success=failures<3;
    assert.deepEqual(await simulate(failures),{
      value:success?'loaded':null, attempts:Math.min(3,failures+1),toasts:success?[]:[message]
    });
  });
}

// Exercise the real entry point's load, layer registration and render branches
// with an injected network failure and a minimal 4F scene.
for (const fail of ['journey_player.js','world.js','frame_instances.js','home_performance.js','indoor_light.js','all']) {
  test('4F still renders when offline: '+fail,async()=>{
    const scene={children:[]}, camera={position:{x:0,y:800,z:1500},aspect:4/3}, draws=[], notices=[];
    const context={
      scene,camera,document:{baseURI,addEventListener(){},documentElement:{dataset:{}}},console:{warn(){}},
      renderer:{render:(...args)=>draws.push(args)},toast:msg=>notices.push(msg),
      setTimeout:fn=>fn(),xrSession:{isPresenting:()=>false},fpvCardboard:{render:()=>false},stageSeen:()=>true,
      xrPresenting:false,dt:.016,controls:{enabled:false},fpv:{active:false},
      lowerFloors:{userData:{solidExterior:false}},overviewSection:true,streetShell:false,syncEntryGlass(){},
      roomsPhoto:{showWallThings(){},restQuilts(){}},
      THREE:{},M:{},cx:0,cy:0,openRoot:{userData:{}},furnRoot:{},
      sun:{},daylight:{},setShadowsEnabled(){},labels:[],
      demand,walkPanel,afterFirstPicture:()=>Promise.resolve(),
      async fetchModule(url){
        if(fail==='all'||new URL(url,baseURI).pathname.endsWith('/'+fail)) throw Error('503');
        return {installWorld:()=>({}),installJourney:()=>{assert.notEqual(fail,'world.js');return {update(){}};}};
      }
    };
    const code=[
      declaration.replace('import(url)','fetchModule(url)'),
      section('const [weave,indoorModule]=','finishKit.setRoomSurfaces'),
      section('const [overviewModule,','let overviewSection'),
      section('const frameBoxes=',"if(new URLSearchParams(location.search).get('journey')"),
      section('const streetHidden=[];', 'renderer.setAnimationLoop(loop);'),
      section('  journeyPlayer?.update','  performancePanel.recordRender')
    ].join('\n');
    const run=Function(...Object.keys(context),'return (async()=>{'+code+'})()');
    await run(...Object.values(context));
    // The walk is loaded after the first picture, on its own.
    for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));
    assert.ok(notices.includes(message));
    assert.deepEqual(draws,[[scene,camera]]);
    assert.equal(context.document.documentElement.dataset.home3dDrawn,'true','the loading note leaves offline too');
  });
}
