// 離線也能開 (asset_sw.js): the worker is run against a pretend server and pretend caches.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {keepOffline} from './asset_stream.js';

const source=readFileSync(new URL('asset_sw.js',import.meta.url),'utf8');
const scope='https://example.test/home3d/';
const lib='https://unpkg.com/three@0.160.0/';
const V1='1'.repeat(40),V2='2'.repeat(40),V3='3'.repeat(40);
const at=p=>new URL(p,scope).href;
const bare=href=>href.split('?')[0];

function site(sha,version){
  const files={
    './':`<script type="importmap">{}</script><link rel="manifest" href="manifest.webmanifest"><script type="module">
      import {a} from './app.js?core=1';import {Orbit} from 'three/addons/controls/OrbitControls.js';
      fetch('model.json');fetch('floor4_units.json')</script> ${version}`,
    'app.js':`import './part.js';import * as T from 'three';const later=['./later_part.js','./gone.js'];
      // see './old_name.js'
      new URL('./assets/dogs/maji.glb',import.meta.url);const n='voice.mp3'; ${version}`,
    'part.js':`part ${version}`,'later_part.js':`later ${version}`,
    'packed_models.js':'export const packed={\n  "dogs/maji.opt.glb": "packed/abc.bin"\n};',
    'model.json':`{"v":"${version}"}`,'floor4_units.json':'{}','manifest.webmanifest':'{}',
    'assets/packed/abc.bin':'dog','assets/voice.mp3':'woof','walk/tile.json':`tile ${version}`,
  };
  const day=String(20+Number(sha[0])).padStart(2,'0');
  return {sha,files,modified:`Fri, ${day} Dec 2026 01:00:00 GMT`,built_at:`2026-12-${day}T01:00:00Z`};
}
/** One browser: a server that can be redeployed or unplugged, caches, and the worker. */
function browser({quota=Infinity}={}){
  const state={stale:null,server:site(V1,'one'),online:true,log:[],down:null,after:null,open:[],dead:false,later:0};
  const navigations=new WeakSet();
  const fetchFake=async(input,init={})=>{
    const href=typeof input==='string'?input:input.url;
    if(state.delay)await new Promise(resolve=>setTimeout(resolve,state.delay(href)/100));
    // Pages takes a little time to return HTML, even when the build edge is warm.
    if(input&&typeof input==='object'&&href===scope&&!navigations.has(input)){
      navigations.add(input);
      await new Promise(resolve=>setTimeout(resolve,4));
    }
    if(state.dead||state.hang?.(href))return new Promise(()=>{});   // connected, never answers
    if(!state.online||state.down?.(href))throw TypeError('Failed to fetch');
    state.log.push({href,cache:init.cache});
    let response;
    if(href.startsWith(lib)){
      // unpkg answers a missing file without CORS: the browser reports a failed fetch, not a 404.
      if(!/\.js$/.test(href))throw TypeError('Failed to fetch');
      response=new Response('three '+href.slice(lib.length)+(href.endsWith('OrbitControls.js')?" from 'three'; // e.g. '../textures/texture.png'":''));
    }
    else{
      let path=bare(href).slice(scope.length)||'./';
      if(path==='index.html')path='./';
      const srv=state.stale?.(path)??state.server;
      const body=path==='build.json'?JSON.stringify({sha:srv.sha,built_at:srv.built_at}):srv.files[path];
      response=body===undefined?new Response('<h1>404</h1>',{status:404,headers:{'content-type':'text/html'}})
        :new Response(body,{headers:{'content-type':path==='./'?'text/html':'text/plain',...(srv.modified?{'last-modified':srv.modified}:{})}});
    }
    state.after?.(href);
    return response;
  };
  const stores=new Map();
  const size=()=>[...stores.values()].reduce((n,m)=>n+[...m.values()].reduce((a,v)=>a+v.body.length,0),0);
  const caches={
    async open(name){
      if(!stores.has(name))stores.set(name,new Map());
      const map=stores.get(name),url=k=>typeof k==='string'?k:k.url;
      return {
        async match(k){const v=map.get(url(k));return v&&new Response(v.body,{headers:v.headers});},
        async put(k,response){
          const body=await response.text();
          if(size()+body.length>quota)throw Object.assign(Error('full'),{name:'QuotaExceededError'});
          map.set(url(k),{body,headers:[...response.headers]});
        },
      };
    },
    async keys(){return [...stores.keys()];},
    async delete(name){return stores.delete(name);},
  };
  let handlers;
  function start(){   // the browser stops an idle worker: only the caches survive
    handlers={};
    vm.runInNewContext(source,{URL,Response,Request,console:{warn(){}},caches,fetch:fetchFake,
      // the worker's waits run a hundred times faster, and its clock can be moved on
      Date:{now:()=>Date.now()+state.later,parse:Date.parse},setTimeout:(f,ms)=>{(state.waits??=[]).push(ms);return setTimeout(f,ms/100);},clearTimeout,
      self:{registration:{scope},addEventListener:(k,v)=>handlers[k]=v,skipWaiting(){},
        clients:{claim(){},matchAll:async()=>state.open.map(id=>({id}))}}});
  }
  start();
  async function send(request,ids){
    let answer;
    handlers.fetch({request,...ids,respondWith:p=>answer=p});
    return answer===undefined?fetchFake(request):answer;
  }
  let pages=0;
  const tab={
    stores,state,start,
    /** A visit: the page and the id it is known by. */
    async open(path=''){
      const id='page'+(++pages);state.open.push(id);
      const response=await send({url:at(path),method:'GET',mode:'navigate',headers:new Headers(),cache:'default'},
        {clientId:'',resultingClientId:id});
      const text=await response.text();
      return {id,text,
        async get(file,cache='default'){
          const url=/^https:/.test(file)?file:at(file);
          const r=await send({url,method:'GET',mode:'cors',headers:new Headers(),cache},{clientId:id,resultingClientId:''});
          if(r.type==='error')throw TypeError('refused');
          if(!r.ok)throw TypeError('status '+r.status);
          return r.text();
        }};
    },
    /** What the page sends once its picture is drawn. */
    async keep(page,sha=state.server.sha){
      let work;
      handlers.message({data:{type:'home3d-keep',sha},source:{id:page.id},waitUntil:p=>work=p});
      await work;
    },
    copies:()=>[...stores.keys()].filter(k=>k.startsWith('home3d-shell-')).map(k=>k.slice(13)),
  };
  return tab;
}

test('first visit saves the whole build: the page, what it names, the dog\'s packed model and three',async()=>{
  const b=browser(),page=await b.open();
  assert.match(page.text,/one/);
  await b.keep(page);
  const kept=[...b.stores.get('home3d-shell-'+V1).keys()];
  for(const file of ['./','app.js','part.js','later_part.js','model.json','floor4_units.json','manifest.webmanifest',
    'assets/packed/abc.bin','assets/voice.mp3','build.json','__complete__'])assert.ok(kept.includes(at(file)),file);
  assert.ok(kept.includes(lib+'build/three.module.js'));
  assert.ok(kept.includes(lib+'examples/jsm/controls/OrbitControls.js'));
  assert.ok(!kept.includes(at('gone.js')),'a name that is not there is skipped');
});

test('second visit without a network opens home with its code, data and dogs',async()=>{
  const b=browser();await b.keep(await b.open());
  b.state.online=false;b.start();
  for(const path of ['','index.html?v=abc','?device=ipad13']){
    const page=await b.open(path);
    assert.match(page.text,/one/);
    assert.match(await page.get('app.js?core=1'),/one/);
    assert.equal(await page.get('later_part.js?retry=5-1'),'later one');
    assert.equal(await page.get('assets/packed/abc.bin?build='+V1),'dog');
    assert.match(await page.get('build.json'),new RegExp(V1));
    assert.match(await page.get(lib+'build/three.module.js'),/three/);
  }
});

test('never saved and no network: the short offline page, not an error',async()=>{
  const b=browser();b.state.online=false;
  assert.match((await b.open()).text,/重新連線/);
});

test('new deploy while a tab is open: the tab keeps its build, and a reload is all new',async()=>{
  const b=browser();await b.keep(await b.open());
  const old=await b.open();
  b.state.server=site(V2,'two');
  assert.equal(await old.get('part.js'),'part one');
  assert.equal(await old.get('walk/tile.json'),'tile two');
  const fresh=await b.open();
  assert.match(fresh.text,/two/);
  assert.equal(await fresh.get('part.js'),'part two');
  assert.equal(await fresh.get('walk/tile.json'),'tile two');
});

test('a first-visit tab is protected once its build is known, saved or not',async()=>{
  const b=browser(),page=await b.open();
  b.state.down=href=>href.endsWith('part.js')&&!href.endsWith('later_part.js');
  await b.keep(page);                                   // the save fails half way
  b.state.down=null;b.state.server=site(V2,'two');
  assert.equal(await page.get('part.js'),'part two');
});

test('the build check fails but the page arrives: no saved file of an older build joins it',async()=>{
  const b=browser();await b.keep(await b.open());
  b.state.server=site(V2,'two');b.start();
  b.state.down=href=>href.includes('build.json');
  const page=await b.open();
  assert.match(page.text,/two/);
  b.state.down=href=>href.includes('part.js');
  await assert.rejects(page.get('part.js'),'the network itself is down');
  b.state.down=null;
  assert.equal(await page.get('part.js'),'part two');
  // once the page says which build it is, it is held to it like any other
  await b.keep(page);
  b.state.server=site(V3,'three');
  assert.equal(await page.get('walk/tile.json'),'tile three');
});

test('a line that never answers opens the saved copy',async()=>{
  const b=browser();await b.keep(await b.open());
  b.state.dead=true;b.start();
  let timer;
  const page=await Promise.race([b.open(),new Promise(r=>timer=setTimeout(r,2000,null))]);
  clearTimeout(timer);
  assert.match(page?.text??'still waiting',/one/);
  assert.equal(await page.get('part.js'),'part one');
});

test('closed pages leave the list even when there is no new build to save',async()=>{
  const b=browser();
  for(let i=0;i<5;i++){b.state.later+=120000;const page=await b.open();b.state.open=[page.id];await b.keep(page);}
  const list=[...b.stores.get('home3d-pins').values()][0].body;
  assert.deepEqual(Object.keys(JSON.parse(list)),['page5']);
});

test('the ⟳ button in one tab leaves another tab tied to its build',async()=>{
  const b=browser();await b.keep(await b.open());
  const old=await b.open();
  b.state.server=site(V2,'two');b.start();
  let click;
  const gone=new Promise(resolve=>vm.runInNewContext(readFileSync(new URL('site_reload.js',import.meta.url),'utf8'),{
    document:{getElementById:id=>id==='siteReload'?{classList:{add(){}},addEventListener:(k,f)=>click=f}:null,addEventListener(){}},
    window:{caches:true},caches:{keys:async()=>[...b.stores.keys()],delete:async k=>b.stores.delete(k)},
    URL,setInterval(){},performance:{getEntriesByType:()=>[]},
    location:{href:scope,replace:resolve},fetch:async()=>({ok:true,json:async()=>({sha:V2})})}));
  click({preventDefault(){},stopPropagation(){}});
  await gone;
  assert.deepEqual(b.copies(),[]);
  assert.match((await b.open('?v=2222222')).text,/two/);
  assert.equal(await old.get('part.js'),'part two');
});

test('new deploy between visits: the new one at once, never the saved old one',async()=>{
  const b=browser();await b.keep(await b.open());
  b.state.server=site(V2,'two');b.start();
  const page=await b.open();
  assert.match(page.text,/two/);
  assert.equal(await page.get('part.js'),'part two');
  // files are revalidated, so the browser's ten-minute HTTP cache cannot hand back the old ones
  assert.equal(b.state.log.findLast(e=>e.href.endsWith('part.js')).cache,'no-cache');
  await b.keep(page);
  b.state.online=false;
  assert.match((await b.open()).text,/two/);
});

test('only the newest build and one still open are stored',async()=>{
  const b=browser();await b.keep(await b.open());
  for(const [sha,name] of [[V2,'two'],[V3,'three']]){b.state.server=site(sha,name);await b.keep(await b.open());}
  assert.deepEqual(b.copies().sort(),[V2,V3]);
  b.stores.set('home3d-models-old',new Map());
  b.state.open=[];b.state.server=site(V1,'one');await b.keep({id:'x'});
  assert.ok(b.copies().length<=2);
  assert.ok(!b.stores.has('home3d-models-old'));
});

test('an interrupted save is never used; the previous one still opens, and the next try finishes',async()=>{
  const b=browser();await b.keep(await b.open());
  b.state.server=site(V2,'two');
  const page=await b.open();
  b.state.down=href=>href.endsWith('later_part.js');
  await b.keep(page);
  assert.deepEqual(b.copies(),[V1]);
  b.state.down=null;b.state.online=false;
  assert.match((await b.open()).text,/one/);
  b.state.online=true;await b.keep(await b.open());
  b.state.online=false;
  assert.match((await b.open()).text,/two/);
});

test('a save cut off with the worker (no completion mark) is not opened',async()=>{
  const b=browser();
  b.stores.set('home3d-shell-'+V1,new Map([[at('./'),{body:'half',headers:[]}]]));
  assert.match((await b.open()).text,/one/);
  b.state.online=false;
  assert.match((await b.open()).text,/重新連線/);
});

test('a deploy in the middle of a save throws the save away',async()=>{
  const b=browser(),page=await b.open();
  b.state.after=href=>{if(href.endsWith('app.js?core=1')||href.endsWith('app.js'))b.state.server=site(V2,'two');};
  await b.keep(page);
  assert.deepEqual(b.copies(),[]);
});

test('storage full: the site still opens; an old copy is given up to make room for the new one',async()=>{
  const none=browser({quota:100}),page=await none.open();
  await none.keep(page);
  assert.deepEqual(none.copies(),[]);
  assert.match((await none.open()).text,/one/);
  const measure=browser();await measure.keep(await measure.open());
  const one=[...measure.stores.values()].reduce((n,m)=>n+[...m.values()].reduce((a,v)=>a+v.body.length,0),0);
  const b=browser({quota:one*1.6});await b.keep(await b.open());
  assert.deepEqual(b.copies(),[V1]);
  b.state.server=site(V2,'two');await b.keep(await b.open());
  assert.deepEqual(b.copies(),[V2]);
});

test('the ⟳ button: caches cleared and reload requests go to the network, which wins',async()=>{
  const b=browser();await b.keep(await b.open());
  const old=await b.open();
  b.state.server=site(V2,'two');
  assert.equal(await old.get('part.js','reload'),'part two');   // site_reload.js refreshing the HTTP cache
  assert.match(await old.get('build.json?t=1'),new RegExp(V2));
  for(const name of [...b.stores.keys()])b.stores.delete(name);
  assert.match((await b.open('?v=2222222')).text,/two/);
  // asking what is live must fail without a network, so the button keeps the saved copy
  await b.keep(await b.open());b.state.online=false;
  const offline=await b.open();
  await assert.rejects(offline.get('build.json?t=2'));
  assert.match(readFileSync(new URL('site_reload.js',import.meta.url),'utf8'),/if \(!sha\) \{ location\.reload\(\); return; \}/);
});

test('the page asks for the save only after its picture, with its build',async()=>{
  const said=[];let draw;
  const workers={register:async()=>{},ready:Promise.resolve({active:{postMessage:m=>said.push(m)}})};
  const work=keepOffline({workers,drawn:()=>new Promise(r=>draw=r),build:async()=>({sha:V1})});
  await new Promise(r=>setImmediate(r));
  assert.equal(said.length,0);
  draw();await work;
  assert.deepEqual(said,[{type:'home3d-keep',sha:V1}]);
});

test('the build told to the worker is the one the page opened with, not one deployed before its picture',async()=>{
  const said=[];let live=V1;
  await keepOffline({workers:{register:async()=>{},ready:Promise.resolve({active:{postMessage:m=>said.push(m.sha)}})},
    drawn:async()=>{live=V2;},build:async()=>({sha:live})});
  assert.deepEqual(said,[V1]);
});

test('the real site: everything home, he and the dogs need is found, and the copy stays small',async()=>{
  const root=new URL('./',import.meta.url);
  let bytes=0;
  const stored=new Set();
  const fetchFake=async href=>{
    href=String(typeof href==='string'?href:href.url);
    if(href.startsWith(lib))return new Response('');
    const path=bare(href).slice(scope.length)||'index.html',file=new URL(path,root);
    if(path==='build.json')return new Response(JSON.stringify({sha:V1}));
    if(!existsSync(file))return new Response('',{status:404});
    return new Response(readFileSync(file),{headers:{'content-type':path==='index.html'?'text/html':'x'}});
  };
  const handlers={};
  vm.runInNewContext(source,{URL,Response,Request,Date,setTimeout,clearTimeout,console,fetch:fetchFake,
    caches:{keys:async()=>[],delete:async()=>true,open:async()=>({match:async k=>String(k).endsWith('build.json')
      ?new Response(JSON.stringify({sha:V1})):undefined,put:async k=>{stored.add(String(k));}})},
    self:{registration:{scope},addEventListener:(k,v)=>handlers[k]=v,clients:{matchAll:async()=>[]}}});
  let work;
  handlers.message({data:{type:'home3d-keep',sha:V1},source:{id:'p'},waitUntil:p=>work=p});
  await work;
  assert.ok(stored.has(at('__complete__')),'the save finished');
  const {packed}=await import('./packed_models.js');
  const later=JSON.parse(readFileSync(new URL('index.html',root),'utf8').match(/id="laterModules">(.*?)<\/script>/s)[1]);
  for(const file of ['./','model.json','floor4_units.json','home_orientation.json','fpv.js','dog_rig.js','avatar_rig.js',
    'asset_stream.js','nl_command.js','site_reload.js','world/world.js','walk3d/world.json','walk3d/stream250/base.json',
    'assets/owner-v7-r5.bin','assets/owner-v7-r5-levels.bin','assets/dog_voices.mp3',
    ...['sara-single','sara-double','pant','squeak','pant-2','pant-3','squeak-41','squeak-42','squeak-43','squeak-44','squeak-45','squeak-46','squeak-48'].map(n=>'assets/'+n+'.mp3'),
    ...['single','double','hungry','hungryDouble','whine'].flatMap((k,i)=>Array.from({length:[11,4,8,2,4][i]},(_,j)=>'assets/'+['a-single','a-double','a-hungry-single','a-hungry-double','a-whine'][i]+'-'+String(j+1).padStart(2,'0')+'.mp3')),
    ...Object.values(packed).map(p=>'assets/'+p),...later.map(u=>bare(u))])assert.ok(stored.has(new URL(file,scope).href),file);
  for(const key of stored)if(key.startsWith(scope)&&!key.endsWith('__complete__')&&!key.endsWith('__pins__')&&!key.endsWith('build.json'))
    bytes+=statSync(new URL(key.slice(scope.length)||'index.html',root)).size;
  console.log('offline copy:',stored.size,'files,',(bytes/1e6).toFixed(1),'MB without three');
  assert.ok(bytes<20e6,String(bytes));
});

test('independent edge entries cannot seal a mixed copy, including stale HTML',async()=>{
  for(const path of ['part.js','./','packed_models.js']){
    const b=browser(),old=b.state.server;
    old.modified='Fri, 25 Dec 2026 01:00:00 GMT';
    b.state.server={...site(V2,'two'),modified:'Fri, 25 Dec 2026 01:02:00 GMT'};
    b.state.stale=p=>p===path?old:null;
    const page=await b.open();await b.keep(page);
    assert.ok(!b.copies().includes(V2),path);
    b.state.stale=null;await b.keep(await b.open());
    assert.ok(b.copies().includes(V2),path+' fresh retry');
  }
});

test('an older edge build answer does not block a newer pinned page',async()=>{
  const b=browser(),old=b.state.server;
  old.built_at='2026-12-25T01:00:00Z';
  b.state.server={...site(V2,'two'),built_at:'2026-12-25T02:00:00Z'};
  const page=await b.open();
  b.state.stale=p=>p==='build.json'?old:null;
  assert.equal(await page.get('part.js'),'part two');
  b.state.stale=null;
  b.state.server={...site(V3,'three'),built_at:'2026-12-25T03:00:00Z'};
  assert.equal(await page.get('part.js'),'part three');
});

test('on wake, discard an interrupted copy before any new save',async()=>{
  const b=browser();await b.keep(await b.open());
  b.stores.set('home3d-shell-'+V2,new Map([[at('./'),{body:'partial',headers:[]}]]));
  b.start();
  await b.open();
  assert.deepEqual(b.copies(),[V1]);
});

test('a silent navigation or build check shares a five-second fallback budget',async()=>{
  const b=browser();await b.keep(await b.open());
  b.state.server=site(V2,'two');
  for(const hang of [()=>true,href=>href===scope]){
    b.state.waits=[];b.state.hang=hang;
    assert.match((await b.open()).text,/one/);
    assert.ok(b.state.waits.reduce((a,n)=>a+n,0)<=5000,String(b.state.waits));
  }
});

test('navigation and uncached module request costs remain visible',async()=>{
  const b=browser();
  const count=()=>b.state.log.map(e=>e.href.startsWith(scope)?e.href.slice(scope.length).split('?')[0]:'external');
  let page=await b.open();await page.get('app.js');
  assert.deepEqual(count(),['build.json','','app.js']);
  await b.keep(page);b.state.log=[];
  page=await b.open();await page.get('app.js');
  assert.deepEqual(count(),['build.json']);
  b.state.server=site(V2,'two');b.state.log=[];
  page=await b.open();await page.get('app.js');
  assert.deepEqual(count(),['build.json','','app.js']);
});

test('stale network HTML and modules cannot join the build named by the edge',async()=>{
  const b=browser(),old=b.state.server;
  old.modified='Fri, 25 Dec 2026 01:00:00 GMT';
  b.state.server={...site(V2,'two'),modified:'Fri, 25 Dec 2026 01:02:00 GMT'};
  b.state.stale=p=>p==='./'?old:null;
  assert.match((await b.open()).text,/one/);
  b.state.stale=null;
  const page=await b.open();
  b.state.stale=p=>p==='part.js'?old:null;
  assert.equal(await page.get('part.js'),'part one');
});

test('without a saved copy a six-second navigation still opens',async()=>{
  const b=browser();b.state.delay=href=>href===scope?6000:0;
  assert.match((await b.open()).text,/one/);
});

test('first navigation does not wait for the build answer',async()=>{
  const b=browser();b.state.hang=href=>href.includes('build.json');
  let timer;
  try{
    const page=await Promise.race([b.open(),new Promise(resolve=>timer=setTimeout(()=>resolve(null),20))]);
    assert.match(page?.text??'waiting',/one/);
  }finally{clearTimeout(timer);}
});

test('A2: an old edge for one second is retried before opening the new page',async()=>{
  const b=browser(),old=b.state.server;
  b.state.server=site(V2,'two');
  let stale=1;
  let stalePart=1;
  b.state.stale=p=>p==='./'&&stale-->0||p==='part.js'&&stalePart-->0?old:null;
  const page=await b.open();
  assert.match(page.text,/two/);
  assert.equal(await page.get('part.js'),'part two');
  await b.keep(page);
  assert.ok(b.copies().includes(V2));
});

test('A: a persistently old edge answers every file and never seals a copy',async()=>{
  const b=browser(),old=b.state.server;
  b.state.server=site(V2,'two');
  b.state.stale=p=>['./','part.js','app.js'].includes(p)?old:null;
  const page=await b.open();
  assert.match(page.text,/one/);
  assert.equal(await page.get('app.js'),old.files['app.js']);
  assert.equal(await page.get('part.js'),'part one');
  await b.keep(page);
  assert.deepEqual(b.copies(),[]);
});
