import test from 'node:test';
import assert from 'node:assert/strict';

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';

// Home from a walk: only a finished one starts the care, at the door, with the rain it came home in.
test('a finished walk brings him to the door and starts 回家照護; an unfinished one does not',{skip},async()=>{
  const T=await import(modulePath.startsWith('/')?'file://'+modulePath:modulePath);
  const {installCare}=await import('./dog_care.js');
  const saved={add:globalThis.addEventListener,timeout:globalThis.setTimeout};
  let listener,later=[];
  globalThis.addEventListener=(name,run)=>{if(name==='home3d:walk-end')listener=run;};
  globalThis.setTimeout=run=>(later.push(run),0);
  try{
    const placed=[],opened=[];
    const fpv={active:false,openLife(){opened.push(1);this.active=true;},setActive(){},placeOwner:p=>placed.push(p),
      playOwner:{x:905,y:560,yaw:0},playHand:{},setPlayActor(){},stopOwner(){},walkOwner:()=>()=>{}};
    const brain={poses:[],playMove(){},playEnd(){}};
    installCare({T,host:{append(){},dataset:{},querySelector:()=>null},scene:new T.Scene(),groups:new Map(),cx:0,cy:0,
      fpv,play:null,brain:()=>brain});
    const end=detail=>{listener({detail});while(later.length)later.shift()();};
    end({finished:false});
    assert.deepEqual([opened.length,placed.length],[0,0]);
    end({finished:true,wet:true});
    assert.equal(opened.length,1);
    assert.deepEqual(placed,[{x:905,y:560,yaw:-Math.PI/2}]);
  }finally{globalThis.addEventListener=saved.add;globalThis.setTimeout=saved.timeout;}
});

test('back after hours away the dogs welcome him at the door; a quick return does not',{skip},async()=>{
  const T=await import(modulePath.startsWith('/')?'file://'+modulePath:modulePath);
  const {installCare}=await import('./dog_care.js');
  const saved={timeout:globalThis.setTimeout,store:globalThis.localStorage,doc:globalThis.document,interval:globalThis.setInterval};
  let later=[];const kept=new Map();
  globalThis.setTimeout=run=>(later.push(run),0);globalThis.setInterval=()=>0;
  globalThis.localStorage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)};
  globalThis.document={hidden:false,addEventListener(){},createElement:()=>({style:{},append(){}}),body:{classList:{contains:()=>false}}};
  try{
    const placed=[];
    const fpv={active:true,openLife(){},setActive(){},placeOwner:p=>placed.push(p),playOwner:{x:905,y:560,yaw:0},playHand:{},
      setPlayActor(){},stopOwner(){},walkOwner:()=>()=>{}};
    const brain={poses:[],playMove(){},playEnd(){}};
    let hour=15,elsewhere=false,mode='';
    globalThis.document.body.matches=list=>!!mode&&list.split(',').includes(mode);
    const open=()=>{installCare({T,host:{append(){},dataset:{},querySelector:()=>null},scene:new T.Scene(),groups:new Map(),cx:0,cy:0,fpv,play:null,brain:()=>brain,
      elsewhere:()=>elsewhere,clock:()=>new Date(Date.UTC(2026,11,24,hour-8))});while(later.length)later.shift()();};
    open();assert.equal(placed.length,0,'first visit');
    open();assert.equal(placed.length,0,'back at once');
    kept.set('home3d-last-seen',String(Date.now()-5*3600e3));
    open();assert.equal(placed.length,1,'after five hours');
    const long=()=>kept.set('home3d-last-seen',String(Date.now()-5*3600e3));
    for(const at of [23,21,8+24-4]){hour=at;long();open();assert.equal(placed.length,1,'the dogs sleep at '+at%24);}
    hour=15;
    for(const m of ['.journey-active','.street-mode']){mode=m;long();open();assert.equal(placed.length,1,'not over '+m);}
    mode='';elsewhere=true;long();open();assert.equal(placed.length,1,'not over the building view or AR');
    elsewhere=false;long();open();assert.equal(placed.length,2,'at home by day again');
  }finally{Object.assign(globalThis,{setTimeout:saved.timeout,localStorage:saved.store,document:saved.doc,setInterval:saved.interval});}
});

test('home through the door: he is shown only once the walk has let go of the camera',{skip},async()=>{
  const T=await import(modulePath.startsWith('/')?'file://'+modulePath:modulePath);
  const {installCare}=await import('./dog_care.js');
  const saved={timeout:globalThis.setTimeout,store:globalThis.localStorage,doc:globalThis.document,interval:globalThis.setInterval};
  let later=[];globalThis.setTimeout=run=>(later.push(run),0);globalThis.setInterval=()=>0;
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  globalThis.document={hidden:false,addEventListener(){},createElement:()=>({style:{},append(){}}),body:{classList:{contains:()=>false}}};
  try{
    const placed=[];let walking=3,asked=0;
    const fpv={active:true,openLife(){},setActive(){},placeOwner:p=>placed.push(p),playOwner:{x:905,y:560,yaw:0},playHand:{},
      followOwner:()=>(asked++,--walking<0),setPlayActor(){},stopOwner(){},walkOwner:()=>()=>{}};
    installCare({T,host:{append(){},dataset:{},querySelector:()=>null},scene:new T.Scene(),groups:new Map(),cx:0,cy:0,fpv,play:null,
      brain:()=>({poses:[],playMove(){},playEnd(){}}),cameHome:true});
    for(let i=0;i<20&&later.length;i++)later.shift()();
    assert.equal(asked,4);assert.equal(placed.length,1);
  }finally{Object.assign(globalThis,{setTimeout:saved.timeout,localStorage:saved.store,document:saved.doc,setInterval:saved.interval});}
});

test('what is started while the welcome loads is not broken off by it',{skip},async()=>{
  const T=await import(modulePath.startsWith('/')?'file://'+modulePath:modulePath);
  const {installCare}=await import('./dog_care.js');
  const saved={timeout:globalThis.setTimeout,store:globalThis.localStorage,doc:globalThis.document,interval:globalThis.setInterval,
    add:globalThis.addEventListener,remove:globalThis.removeEventListener};
  let later=[];const heard=new Map();
  globalThis.setTimeout=run=>(later.push(run),0);globalThis.setInterval=()=>0;
  globalThis.addEventListener=(name,run)=>heard.set(name,run);globalThis.removeEventListener=name=>heard.delete(name);
  globalThis.localStorage={getItem:()=>String(Date.now()-5*3600e3),setItem(){}};
  globalThis.document={hidden:false,addEventListener(){},createElement:()=>({style:{},append(){}}),body:{classList:{contains:()=>false},matches:()=>false}};
  try{
    const cases={nothing:()=>{},workout:w=>{w.fpv.workoutState={active:true};},list:w=>{w.host.dataset.homeList='1';},
      command:()=>heard.get('home3d:order')({moves:true}),lights:()=>heard.get('home3d:order')({moves:false}),
      menu:w=>w.fpv.startScene('vacuum','吸地板')};
    for(const [name,start] of Object.entries(cases)){
      later=[];heard.clear();
      const placed=[],host={append(){},dataset:{},querySelector:()=>null};
      const fpv={active:true,openLife(){},setActive(){},placeOwner:p=>placed.push(p),playOwner:{x:905,y:560,yaw:0},playHand:{},
        setPlayActor(){},stopOwner(){},walkOwner:()=>()=>{},started:[],startScene(id){this.started.push(id);return {state:'done'};}};
      let brain=null;
      installCare({T,host,scene:new T.Scene(),groups:new Map(),cx:0,cy:0,fpv,play:null,brain:()=>brain,
        clock:()=>new Date(Date.UTC(2026,11,24,7))});
      later.shift()();   // the dogs are not ready yet
      start({fpv,host});
      brain={poses:[],playMove(){},playEnd(){}};
      for(let i=0;i<5&&later.length;i++)later.shift()();
      assert.equal(placed.length,name==='nothing'||name==='lights'?1:0,name);
      if(name==='menu')assert.deepEqual(fpv.started,['vacuum'],'the scene itself still starts');
    }
  }finally{Object.assign(globalThis,{setTimeout:saved.timeout,localStorage:saved.store,document:saved.doc,setInterval:saved.interval,
    addEventListener:saved.add,removeEventListener:saved.remove});}
});

test('nobody is welcomed before the room is on screen: it waits for the first picture',{skip},async()=>{
  const T=await import(modulePath.startsWith('/')?'file://'+modulePath:modulePath);
  const {installCare}=await import('./dog_care.js');
  const saved={timeout:globalThis.setTimeout,store:globalThis.localStorage,doc:globalThis.document,interval:globalThis.setInterval};
  const later=[];
  globalThis.setTimeout=run=>(later.push(run),0);globalThis.setInterval=()=>0;
  globalThis.localStorage={getItem:()=>String(Date.now()-5*3600e3),setItem(){}};
  const shown={};
  globalThis.document={hidden:false,addEventListener(){},createElement:()=>({style:{},append(){}}),documentElement:{dataset:shown},
    body:{classList:{contains:()=>false},matches:()=>false}};
  try{
    const placed=[];
    const fpv={active:true,openLife(){},setActive(){},placeOwner:p=>placed.push(p),playOwner:{x:905,y:560,yaw:0},playHand:{},
      setPlayActor(){},stopOwner(){},walkOwner:()=>()=>{}};
    installCare({T,host:{append(){},dataset:{},querySelector:()=>null},scene:new T.Scene(),groups:new Map(),cx:0,cy:0,fpv,play:null,
      brain:()=>({poses:[],playMove(){},playEnd(){}}),clock:()=>new Date(Date.UTC(2026,11,24,7))});
    for(let i=0;i<20&&later.length;i++)later.shift()();
    assert.equal(placed.length,0,'still loading');
    shown.home3dDrawn='true';
    while(later.length)later.shift()();
    assert.equal(placed.length,1,'once the room is seen');
  }finally{Object.assign(globalThis,{setTimeout:saved.timeout,localStorage:saved.store,document:saved.doc,setInterval:saved.interval});}
});
test('before the first picture nothing but the status-free boot note is in its place',async()=>{
  const {readFileSync}=await import('node:fs');
  const css=readFileSync(new URL('./indoor_ui.css',import.meta.url),'utf8');
  assert.match(css,/html:not\(\[data-home3d-drawn\]\) #stage :is\(\.home-status,\.command-stack\)\{display:none\}/);
});
