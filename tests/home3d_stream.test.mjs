import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {packed} from '../docs/packed_models.js';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../docs/'+file,import.meta.url),'utf8');
test('Pages worker only caches models keyed by full build SHA',async()=>{
  assert.match(read('index.html'),/homeAssetSHA=sha/);
  assert.match(read('asset_stream.js'),/set\('build',globalThis.homeAssetSHA\)/);
  const scope='https://example.test/home3d/',handlers={},stores=new Map();
  let loads=0;
  const caches={async open(k){
    if(!stores.has(k))stores.set(k,new Map());
    const m=stores.get(k);
    return {match:r=>m.get(r.url),put:(r,v)=>m.set(r.url,v)};
  },keys:()=>[...stores.keys()],delete:k=>stores.delete(k)};
  vm.runInNewContext(read('asset_sw.js'),{URL,caches,self:{registration:{scope},addEventListener:(k,v)=>handlers[k]=v},
    fetch:async()=>new Response(String(++loads))});
  function request(path){
    let response;
    handlers.fetch({request:new Request(new URL(path,scope)),respondWith:p=>response=p});
    return response;
  }
  const name='assets/avatar.opt.glb';
  for(const path of ['','build.json','index.html','fpv.js',name,'../'+name+'?build='+'a'.repeat(40)])assert.equal(request(path),undefined);
  for(const letter of ['a','a','b'])await request(name+'?build='+letter.repeat(40));
  assert.equal(loads,2);
  assert.equal(stores.size,1);
});

import {pathToFileURL} from 'node:url';
import {roomBatches} from '../docs/world/room_batches.js';
import {makeDogRig} from '../docs/dog_rig.js';
const path=process.env.HOME3D_THREE_MODULE;
const T=path?await import(pathToFileURL(path)):null;
test('room pass merges then restores exact seat picks and respects split fades',{skip:!T},()=>{
  const parent=new T.Group(),material=new T.MeshLambertMaterial();
  const items=[-2,2].map(x=>{
    const mesh=new T.Mesh(new T.BoxGeometry().toNonIndexed().translate(x,0,0),material);
    Object.assign(mesh.userData,{furniture:true,journeyOwner:{},id:x});
    parent.add(mesh);return mesh;
  });
  const pass=roomBatches(T,parent,[{points:[[-5,-5],[5,-5],[5,5],[-5,5]]}],0,0);
  const camera=new T.PerspectiveCamera(60,1,.1,100);
  camera.position.z=10;camera.updateMatrixWorld();
  const visible=()=>parent.children.filter(m=>m.visible).length;
  pass.begin(camera,false);assert.equal(visible(),1);pass.end();
  for(const x of [-2,2]){
    const ray=new T.Raycaster(new T.Vector3(x,0,10),new T.Vector3(0,0,-1));
    assert.equal(ray.intersectObjects(parent.children)[0].object.userData.id,x);
  }
  camera.rotation.y=Math.PI;camera.updateMatrixWorld();
  pass.begin(camera,false);assert.equal(visible(),0);pass.end();
  items[0].visible=false;pass.begin(camera,false);assert.equal(items[1].visible,true);pass.end();
  assert.equal(items[0].visible,false);
});
test('dog gait allocates no Three vectors, quaternions or matrices over 120 frames',{skip:!T},()=>{
  let count=0;
  const tracked={...T};
  for(const name of ['Vector2','Vector3','Matrix4','Quaternion'])tracked[name]=class extends T[name]{
    constructor(...args){super(...args);count++;}
  };
  const rig=makeDogRig(tracked,{id:'狗-1',name:'瑪吉',w:24,d:58,h:42});
  assert.ok(count>0);count=0;
  const pose={state:'walk',speed:55};
  for(let i=0;i<120;i++)rig.update(1/60,pose);
  assert.equal(count,0);
});

test('compressed avatar walks and climbs without allocating Three math objects',{skip:!T},async()=>{
  const {register}=await import('node:module');
  const base=new URL('../examples/jsm/',pathToFileURL(path)).href;
  register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){
    if(s.startsWith('three/addons/'))return {url:${JSON.stringify(base)}+s.slice(13),shortCircuit:true};
    return n(s,c);
  }`));
  const saved=globalThis.fetch,progress=globalThis.ProgressEvent,urls=[];
  globalThis.ProgressEvent??=class extends Event {};
  // Packed fetch passes a URL; Three's FileLoader passes a Request.
  globalThis.fetch=async input=>{
    const {url}=new Request(input);
    urls.push(url);
    return new Response(readFileSync(new URL(url)));
  };
  try{
    let count=0;
    const tracked={...T};
    for(const name of ['Vector2','Vector3','Matrix4','Quaternion'])tracked[name]=class extends T[name]{
      constructor(...args){super(...args);count++;}
    };
    const {createAvatar}=await import('../docs/avatar_rig.js');
    const rig=createAvatar({THREE:tracked,scene:new T.Scene()});
    await rig.load();
    const expected=globalThis.DecompressionStream?packed['avatar.opt.glb']:'avatar.opt.glb';
    assert.deepEqual(urls,[new URL('../docs/assets/'+expected,import.meta.url).href]);
    const pose={visible:true,x:0,z:0,yaw:0,walking:true,walkDistance:0,dt:1/60,stairAt:()=>2};
    rig.update(pose);assert.ok(count>0);count=0;
    for(let i=1;i<=120;i++){pose.walkDistance=i;pose.z=-i;rig.update(pose);}
    assert.equal(count,0);
  }finally{globalThis.fetch=saved;globalThis.ProgressEvent=progress;}
});

import {World} from '../docs/world/world.js';
import {warmStages} from '../docs/world/world_loading.js';
import {resizeBurst} from '../docs/input_schedule.js';
test('a resize storm coalesces, including its max-wait timer',()=>{
  const callbacks=new Map();let calls=0,id=0;
  const resize=resizeBurst(()=>calls++,{setTimeout(f){callbacks.set(++id,f);return id;},clearTimeout(k){callbacks.delete(k);}});
  for(let i=0;i<20;i++)resize();
  assert.equal(calls,0);assert.equal(callbacks.size,2);
  callbacks.get(id)();assert.equal(calls,1);assert.equal(callbacks.size,0);
});
test('outdoor warm-up yields after each layer and never rescans previous layers',()=>{
  const world=new World({root:{add(){},remove(){}},context:{}});
  let scans=0;
  for(let i=0;i<3;i++)world.addLayer({id:String(i),region(){scans++;return [0,0,100,100];},build(){return {};},dispose(){}});
  world.setEnabled(true);
  const step=warmStages(world,0,0);
  for(let i=1;i<=3;i++){
    const result=step(4);
    assert.equal(scans,i);assert.equal(result.done,i);assert.equal(result.complete,i===3);
  }
});

test('road worker matches the synchronous clipping plan and releases resources',async()=>{
  const {prepareHomeRoads}=await import('../docs/world/layers/roads.js');
  const {planRoads}=await import('../docs/world/world_loading.js');
  const saved=globalThis.self,worker=globalThis.Worker;
  const roads=[{id:'p',n:'road',k:'residential',w:5,p:[[-5,0],[5,0]]}];
  const context={grid:{x0:-10,z0:-10,nx:2,nz:2,step:20,h:[0,0,0,0]},data:{roads},transform:{anchor:[0,0]}};
  let terminated=false;
  try{
    globalThis.self={};
    await import('../docs/world/road_worker.js');
    globalThis.Worker=class {
      postMessage(data){self.postMessage=result=>this.onmessage({data:structuredClone(result)});self.onmessage({data});}
      terminate(){terminated=true;}
    };
    await planRoads(context);
    assert.ok(terminated);assert.ok(context.roadPlan.tiles.size);
    assert.deepEqual(context.roadPlan,prepareHomeRoads(roads,()=>0,[0,0]));
  }finally{globalThis.self=saved;globalThis.Worker=worker;}
});

test('stream bootstrap imports only exported names',async()=>{
  for(const file of ['asset_stream','input_schedule']){
    const api=await import('../docs/'+file+'.js');
    const statement=read('index.html').split('\n').find(s=>s.endsWith("from './"+file+".js';"));
    for(const name of statement.match(/\{([^}]+)\}/)[1].split(','))assert.ok(name.trim() in api,name);
  }
});

test('resolved tiles yield to controls and stale queued work cannot reattach',async()=>{
  const {streamedTile}=await import('../docs/world/layers/stream.js');
  const context={attachQueue:[],THREE:{Group:class {add(){}}},loadTile:async()=>({})};
  let created=0;
  const group=streamedTile(context,{key:'tile'},()=>{created++;},()=>{});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(context.attachQueue.length,1);assert.equal(created,0);
  group.release();context.attachQueue.shift()();assert.equal(created,0);
});

test('worker detail plans reproduce the shipped route, parking and park layout',async()=>{
  const data=JSON.parse(read('walk3d/stream250/base.json'));
  const {createTransform,homeFootprint}=await import('../docs/world/world.js');
  const {laneNetwork,scheduledNetwork,routeSegments,laneScooters,laneMirrors}=await import('../docs/world/layers/lanes.js');
  const {parkLayer}=await import('../docs/world/layers/park.js');
  const {createSidewalkPaths}=await import('../docs/world/layers/streetscape.js');
  const saved=globalThis.self;
  try{
    let result;
    globalThis.self={postMessage:value=>{result=structuredClone(value);}};
    await import('../docs/world/road_worker.js?detail');
    self.onmessage({data:{data,grid:data.grid,anchor:createTransform(homeFootprint(data),data.grid,0).anchor}});
    const plan=result.details;
    const context={data,lanePlan:plan,parkPlan:plan.park,laneRouteSegments:plan.segments};
    const net=scheduledNetwork(context),original=laneNetwork(data);
    const segs=routeSegments({data,sidewalkPath:createSidewalkPaths(data,()=>0)});
    assert.deepEqual(plan.segments,segs);
    assert.deepEqual(laneMirrors(net,plan.segments),laneMirrors(original,segs));
    for(const [i,lane] of net.lanes.entries())
      assert.deepEqual(laneScooters(net,lane,plan.segments),laneScooters(original,original.lanes[i],segs));
    assert.deepEqual(parkLayer().region(context),parkLayer().region({data}));
    const {landmarksLayer}=await import('../docs/world/layers/landmarks.js');
    assert.deepEqual(landmarksLayer().region({data,landmarkPlan:plan.landmarks}),landmarksLayer().region({data}));
  }finally{globalThis.self=saved;}
});
