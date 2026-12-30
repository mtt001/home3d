import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {outings,crossings,signalStep} from '../docs/walk3d/outing.js';
import {measurePath,pathPoint,projectPath} from '../docs/world/mobility_paths.js';
import {createWalkSpace,repairWalkPath,placeWalkDog,guideWalkDog} from '../docs/walk3d/dog_walk.js';
import {streetSequence,vergePlan,streetLabel} from '../docs/walk3d/park_street.js';
const world=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
const space=createWalkSpace(world),park=outings(world).find(r=>r.park);
const path=measurePath(repairWalkPath(park.p,world,space).points),zones=crossings(path.points,world.crosswalks);
test('WORLD3 mapped lane order and park transition',()=>{
  const stages=streetSequence(path);
  assert.deepEqual(stages.map(s=>s.zh),['金湖路326巷','成功路五段45巷','成功路五段','大湖公園','錦帶橋']);
  for(const s of stages.slice(0,3)){
    const q=pathPoint(path,s.at+25);
    assert.ok(world.roads.some(r=>r.n===s.zh&&projectPath(measurePath(r.p),[q.x,q.z]).distance<8));
    assert.ok(streetLabel(stages,s.at).startsWith(s.zh));
  }
});
test('WORLD3 clear verges and stop before entering a crossing even at 16x',()=>{
  const trees=vergePlan(path,space,zones);
  assert.ok(trees.length>10&&zones.length);
  for(const p of trees)assert.ok(space.safe(...p,.72)&&projectPath(path,p).distance>1.75);
  for(const zone of zones){
    assert.equal(signalStep(zones,zone.at-1,zone.at+1,2).distance,zone.at);
    assert.equal(signalStep(zones,zone.at,zone.at+1,7).distance,zone.at+1);
  }
});
test('WORLD3 both dogs can reach the park and return along the mapped path',()=>{
  const sample=d=>pathPoint(path,d);
  for(const sign of [1,-1])for(let i=0;i<=Math.ceil(path.length);i++){
    const distance=Math.min(i,path.length),p=sample(distance);
    let other;
    for(const index of [0,1]){
      const q=placeWalkDog({sample,total:path.length,distance,sign,index,space,other});
      assert.ok(q&&space.clearLine(p.x,p.z,q.x,q.z),[distance,sign,index].join('/'));
      other=q;
    }
  }
});
import {lensFloor} from '../docs/walk3d/outing.js';
test('WORLD3 follow lens clears the crest even when the camera itself is over low ground',()=>{
  const terrain=(x,z)=>z>2&&z<3?2.2+x*.2:0;
  const y=lensFloor({x:0,z:5},{x:0,y:0,z:0},terrain);
  assert.ok(y>4.8&&y<7);
  assert.equal(lensFloor({x:0,z:5},{x:0,y:0,z:0},()=>0),1.9);
});

import {meadowRoute,parkBeat,parkDog,PLAY_SECONDS,returnStep} from '../docs/walk3d/park_game.js';
const extended=meadowRoute(world,park),lawn=extended.p.at(-1);
test('WORLD3 meadow extension stays on an existing footway and keeps all original points',()=>{
  assert.deepEqual(extended.p.slice(0,park.p.length),park.p);
  assert.deepEqual(lawn,[-66,-766.4]);
  assert.ok(measurePath(extended.p).length-path.length>19);
  assert.equal(meadowRoute({roads:[]},park),park);
});
test('WORLD3 alternating fetch arcs remain on land, separated and within a five metre lead',()=>{
  const p={x:lawn[0],z:lawn[1]};
  let last;
  const participants=new Set();
  for(let i=0;i<PLAY_SECONDS*60;i++){
    const beat=parkBeat(i/60),pair=[0,1].map(k=>parkDog(p,k,beat));
    if(beat.collect)participants.add(beat.round);
    for(const [k,q] of pair.entries()){
      assert.ok(space.safe(q.x,q.z)&&space.clearLine(p.x,p.z,q.x,q.z));
      assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<5);
      if(last)assert.ok(Math.hypot(q.x-last[k].x,q.z-last[k].z)<.072);
    }
    assert.ok(pair[0].x-pair[1].x>1.2);
    last=pair;
  }
  assert.equal(participants.size,2);
});
test('WORLD3 return travels the original route backwards and respects red lights',()=>{
  let d=measurePath(extended.p).length,waited=false;
  for(let i=0;i<10000&&d>0;i++){
    const signal=signalStep(zones,d,returnStep(d,.05,16),waited?7:1);
    if(signal.wait)waited=true;
    assert.ok(signal.distance<=d);
    d=signal.distance;
  }
  assert.ok(waited);assert.equal(d,0);
});

import {buildGarden} from '../docs/walk3d/park_garden.js';
const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('WORLD3 park builds two local walkers, companion, fetch ball and reversible weather',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color(0xcbe6ef);scene.fog=new T.Fog(scene.background,20,300);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>0,space);
  const dogs=[new T.Group(),new T.Group()];
  const frame={enabled:true,p,dt:1/30,beat:parkBeat(3),dogs,dark:true,rain:true,reduced:false};
  for(let i=0;i<120;i++)garden.update(frame);
  assert.equal(scene.getObjectByName('Exterior rain').visible,true);
  assert.notEqual(scene.background.getHex(),0xcbe6ef);
  const actors=[];
  scene.traverse(o=>{if(o.userData.mobility)actors.push(...o.userData.mobility.walkers);});
  assert.equal(actors.length,2);assert.ok(actors.some(a=>a.dog));
  for(let i=0;i<120;i++)garden.update({...frame,beat:null,rain:false,dark:false});
  assert.equal(scene.getObjectByName('Exterior rain').visible,false);
  assert.equal(scene.background.getHex(),0xcbe6ef);
});

import {runInNewContext} from 'node:vm';
test('Walk startup distinguishes module/network failures from WebGL and exposes retry',()=>{
  const html=readFileSync(new URL('../docs/walk3d/walk3d.html',import.meta.url),'utf8');
  const nodes={'#ui':{style:{}},'#info':{},'#reload-walk':{hidden:true}};
  const handlers={};
  runInNewContext(html.match(/<script>\s*(function showError[\s\S]*?)<\/script>/)[1],{
    document:{querySelector:key=>nodes[key]},addEventListener:(name,fn)=>handlers[name]=fn
  });
  handlers.unhandledrejection({reason:new Error('Failed to fetch dynamically imported module: street.js')});
  assert.match(nodes['#info'].textContent,/模組.*street\.js/);
  assert.doesNotMatch(nodes['#info'].textContent,/WebGL/);
  assert.equal(nodes['#reload-walk'].hidden,false);
  handlers.error({message:'Error creating WebGL context'});
  assert.match(nodes['#info'].textContent,/無法啟動 WebGL 2/);
});

import {makeNeighbour,greeting} from '../docs/walk3d/neighbour.js';
import {streetAttention,formation,scentAhead} from '../docs/walk3d/outing.js';
import {makeDogRig} from '../docs/dog_rig.js';
import {worldDogTip,createWorldLeashes} from '../docs/avatar_leashes.js';
import {createJourneyAudio} from '../docs/world/journey_audio.js';

test('Lane greeting eases in and out with distance, independent of frame rate',()=>{
  let a=0,b=0;
  for(let i=0;i<60;i++){
    const next=greeting(a,2,1/60);
    assert.ok(next>=a&&next-a<.066);a=next;
    if(i%2===0)b=greeting(b,2,1/30);
  }
  assert.ok(a>.98&&Math.abs(a-b)<1e-10);
  for(let i=0;i<60;i++)a=greeting(a,12,1/60);
  assert.ok(a<.02);
});
test('Lane companion faces the party, then culls at distance',{skip:!threePath},async()=>{
  const T=await import(threePath);
  const n=makeNeighbour(T,{sample:d=>pathPoint(path,d)},space,()=>0);
  assert.ok(n);
  const p=pathPoint(path,30.5);
  for(let i=0;i<60;i++)n.update(p,1/60);
  const target=n.update(p,1/60);
  assert.ok(Math.hypot(p.x-target.x,p.z-target.z)>1.5);
  assert.ok(n.root.children[2].rotation.z<-1.9);
  assert.ok(n.root.children[3].children[0].rotation.y>.25);
  assert.equal(n.update(pathPoint(path,160),1/60),null);
  assert.equal(n.root.visible,false);
});
test('Both rigs keep finite harnesses and ropes through pole and tree stops',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene();
  const items=[{id:'狗-1',name:'瑪吉',w:24,d:58,h:42},{id:'狗-2',name:'莎拉',w:23,d:55,h:40}];
  const dogs=items.map(item=>makeDogRig(T,item).root);
  const hands=[-1,1].map(side=>new T.Vector3(0,.95,.25*side));
  const ropes=createWorldLeashes({THREE:T,scene,scale:.01});
  const stops=scentAhead(path,[[10.77886,-28.82762],[56.71396,-24.07238]]);
  assert.deepEqual(stops.map(s=>s.dog),[0,1]);
  for(const stop of stops){
    const p=pathPoint(path,stop.at);
    for(const [i,h] of hands.entries())h.set(p.x,.95,p.z+(i?1:-1)*.25);
    for(let frame=0;frame<90;frame++){
      const tips=dogs.map((dog,i)=>{
        const sniff=stop.dog===i&&frame<75;
        const q=formation(p,{x:p.dx,z:p.dz},i,1,0,0,sniff?stop:null);
        assert.ok(space.clearLine(p.x,p.z,q.x,q.z));
        dog.position.set(q.x,0,q.z);dog.scale.setScalar(.01);dog.rotation.y=Math.atan2(-q.dz,q.dx);
        dog.userData.update(1/30,{state:sniff?'sniff':'walk',...streetAttention(dog.position,sniff?stop:p,sniff,false)});
        dog.updateMatrixWorld(true);
        const tip=worldDogTip(T,dog,items[i]);
        assert.ok(tip.toArray().every(Number.isFinite));return tip;
      });
      ropes.update({hands,tips,dt:1/30,body:p});
      assert.ok(ropes.meshes.every(m=>m.visible));
    }
  }
  ropes.dispose();
});

test('City sound is opt-in and a nearby scooter or collar triggers only once',async t=>{
  let notes=0,contexts=0;
  const knob={setTargetAtTime(){},setValueAtTime(){},exponentialRampToValueAtTime(){}};
  const node=()=>({gain:knob,frequency:{...knob},Q:{},connect(){},disconnect(){},start(){notes++;},stop(){}});
  const saved=globalThis.AudioContext;
  t.after(()=>{if(saved)globalThis.AudioContext=saved;else delete globalThis.AudioContext;});
  globalThis.AudioContext=class {
    constructor(){contexts++;this.currentTime=1;this.sampleRate=8000;}
    createGain=node;createBiquadFilter=node;createOscillator=node;createBufferSource=node;
    createBuffer(){return {getChannelData:()=>new Float32Array(16000)};}
    resume(){} close(){}
  };
  const a=createJourneyAudio(),s={playing:true,neighbourhood:true,type:'outdoor-route',walkDistance:0,friend:true,scooter:5};
  a.update(s);assert.equal(contexts,0);
  assert.ok(await a.toggle());assert.equal(notes,1);
  a.update(s);assert.equal(notes,5);
  for(let i=0;i<30;i++)a.update(s);
  assert.equal(notes,5);
  a.update({...s,friend:false,scooter:16,park:true});assert.equal(notes,7);
  a.update({...s,friend:false,sniff:true,park:true});assert.equal(notes,11);
  a.mute();a.update(s);assert.equal(notes,11);a.dispose();
});

import {pedestriansLayer} from '../docs/world/layers/pedestrians.js';
test('Passing walkers slow down and glance without reversing direction',{skip:!threePath},async()=>{
  const T=await import(threePath),p=[[0,0],[0,30]];
  const layer=pedestriansLayer().build({THREE:T,ground:()=>0,transform:{anchor:[0,0]},data:{
    roads:[{id:0,p}],routes:[{p}],sidewalks:[{p,road_id:0,rise:0,w:2,spans:[[0,0,1]]}]}});
  const start=layer.userData.mobility.walkers[0],matrix=new T.Matrix4();
  let previous=start;
  for(let i=0;i<60;i++){
    layer.userData.animate(1/60,{greet:true,people:[[1.5,start.z+.5]]});
    const q=layer.userData.mobility.walkers[0];
    assert.ok(q.z>=previous.z&&q.z-previous.z<.021);
    previous=q;
  }
  assert.ok(previous.z-start.z<.5);
  layer.children[0].getMatrixAt(0,matrix);
  assert.ok(matrix.elements[8]>.25);
  layer.userData.dispose();
});

import {followFocus,passingVehicleFade} from '../docs/world/walk_fade.js';
test('Passing scooter fade follows each visible dog, gated by follow view',()=>{
  const mat={onBeforeCompile(){}},update=passingVehicleFade(mat);
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'void main() {\n#include <opaque_fragment>\n}'};
  mat.onBeforeCompile(shader);
  assert.equal(mat.transparent,true);
  assert.match(shader.fragmentShader,/diffuseColor\.a\*=1\.-\.91\*aperture/);
  assert.doesNotMatch(shader.fragmentShader,/discard|gl_FragCoord/);
  assert.match(shader.vertexShader,/passView=mvPosition/);
  assert.match(shader.fragmentShader,/smoothstep\(\.92,1\.,t\)/);
  assert.match(shader.fragmentShader,/if\(walkFocus.w>0/);
  const {walkLeft,walkRight,walkFocus}=shader.uniforms;
  const a={visible:true,position:{x:1,y:3,z:5}},b={visible:true,position:{x:-1,y:0,z:2}};
  followFocus(a.position);update([a,b]);
  assert.deepEqual(walkLeft.value,[1,3.24,5,.67]);
  assert.deepEqual(walkRight.value,[-1,.24,2,.67]);
  const identity=walkLeft.value;
  a.visible=false;b.position.x=3;update([a,b]);
  assert.equal(walkLeft.value,identity);
  assert.equal(walkLeft.value[3],0);assert.equal(walkRight.value[0],3);
  followFocus(null);assert.equal(walkFocus.value[3],0);
  const fallback={vertexShader:'unsupported',fragmentShader:'void main() {}'};
  mat.onBeforeCompile(fallback);assert.equal(fallback.vertexShader,'unsupported');
});

import {carryPoint,BALL_RADIUS} from '../docs/walk3d/park_game.js';
import {leashClips,SWIVEL_HEIGHT} from '../docs/walk3d/leash_clips.js';
test('Both fetchers pivot smoothly and keep facing home until release',()=>{
  for(const k of [0,1]){
    let previous;
    for(let i=0;i<=480;i++){
      const q=parkDog({x:0,z:0},k,parkBeat(8*k+i/60));
      assert.ok(Math.abs(Math.hypot(q.dx,q.dz)-1)<1e-6);
      if(previous)assert.ok(Math.hypot(q.dx-previous.dx,q.dz-previous.dz)<.12);
      if(i>=285&&i<=420)assert.ok(q.dx*q.x+q.dz*q.z<-.9);
      previous=q;
    }
    assert.ok(previous.dz>.8);
  }
});
test('Fetch follows each muzzle, releases onto grass and keeps swivels on the harness',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const dogs=[1,2].map(i=>makeDogRig(T,{id:'狗-'+i}).root);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>.03,space);
  const ball=scene.getObjectByName('Fetch ball'),update=leashClips(T,scene);
  const clips=scene.getObjectByName('Leash swivels');
  const frame={enabled:true,p,dt:1/60,dogs,dark:false,rain:false,reduced:true};
  for(const [k,dog] of dogs.entries()){
    dog.scale.setScalar(.01);
    const head=dog.getObjectByName('head');
    for(const time of [5,5.5,6,7.05]){
      const beat=parkBeat(8*k+time),q=parkDog(p,k,beat);
      dog.position.set(q.x,0,q.z);dog.rotation.y=Math.atan2(-q.dz,q.dx);
      dog.userData.update(1/60,{state:'chase',phase:time*4,speed:135});
      head.rotation.y+=.23;
      garden.update({...frame,beat});
      if(time<7){
        const local=head.worldToLocal(ball.position.clone());
        assert.ok(local.distanceTo(new T.Vector3(14,-4.2,0))<1e-6);
      }else assert.ok(Math.abs(ball.position.y-.03-BALL_RADIUS)<1e-6);
      const anchor=worldDogTip(T,dog),tip=anchor.clone();tip.y+=SWIVEL_HEIGHT;
      update(dogs.map((_,i)=>({visible:i===k})),dogs,[tip,tip]);
      const m=new T.Matrix4();clips.getMatrixAt(0,m);
      assert.equal(clips.count,1);
      assert.ok(new T.Vector3().setFromMatrixPosition(m).distanceTo(anchor)<.0001);
    }
  }
  update(null,dogs,[]);assert.equal(clips.visible,false);
  assert.ok(carryPoint(new T.Group(),new T.Vector3()).toArray().every(Number.isFinite));
});

import {attachSwivel} from '../docs/walk3d/leash_clips.js';
test('Sculpted dogs use their own scaled D-ring, procedural dogs retain rig anchors',{skip:!threePath},async()=>{
  const T=await import(threePath);
  for(const name of ['maji','sara']){
    const holder=new T.Group(),dog=new T.Group(),tip=new T.Vector3(2,3,4);
    holder.name='sculpt-body';holder.scale.y=name==='sara'?40/42:1;
    dog.add(holder);dog.position.set(-66,16,-766);dog.scale.setScalar(.01);dog.rotation.y=.7;
    attachSwivel(dog,tip);assert.equal(tip.y,3+SWIVEL_HEIGHT);
    dog.userData.sculpt='assets/dogs/'+name+'-sculpt-v3.glb';
    attachSwivel(dog,tip);tip.y-=SWIVEL_HEIGHT;holder.worldToLocal(tip);
    assert.ok(Math.abs(tip.x-4.6)<.001&&Math.abs(tip.z)<.001);
    assert.ok(Math.abs(tip.y-(name==='sara'?33.5:33.7))<.001);
  }
});

import {fetchFlight} from '../docs/walk3d/park_game.js';
test('Fetch bounces lose height and settle at the same pickup mark before either dog arrives',()=>{
  let last=fetchFlight(0);
  for(let i=1;i<=240;i++){
    const sample=fetchFlight(i/120);
    assert.ok(sample.toss>=last.toss&&sample.toss<=1&&sample.lift>=0);
    assert.ok(sample.toss-last.toss<.007&&Math.abs(sample.lift-last.lift)<.052);
    last=sample;
  }
  for(const impact of [1.06,1.46,1.62])assert.ok(fetchFlight(impact).lift<1e-8);
  assert.ok(Math.abs(fetchFlight(1.26).lift-.1962)<1e-6);
  assert.ok(Math.abs(fetchFlight(1.54).lift-.031392)<1e-6);
  for(const t of [3.74,11.74]){
    assert.equal(parkBeat(t).toss,1);
    assert.equal(parkBeat(t).lift,0);
  }
});

test('Ball shadow tracks turf, softens in flight and switches off in reduced detail',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const texture=new T.Texture(),garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>.125,space,texture);
  const frame={enabled:true,p,dt:1/60,dogs:[new T.Group(),new T.Group()],dark:false,rain:false,reduced:false};
  const ball=scene.getObjectByName('Fetch ball'),shadow=scene.getObjectByName('Fetch contact');
  garden.update({...frame,beat:parkBeat(2.91)});
  assert.equal(shadow.material.map,texture);assert.ok(shadow.visible);
  assert.equal(shadow.position.x,ball.position.x);
  const airborne=shadow.material.opacity,rotation=ball.quaternion.clone();
  garden.update({...frame,beat:parkBeat(3.42)});
  assert.ok(shadow.material.opacity>airborne);
  assert.ok(Math.abs(ball.position.y-BALL_RADIUS-.024)<1e-6);
  assert.ok(rotation.angleTo(ball.quaternion)>.1);
  garden.update({...frame,beat:parkBeat(3.5),reduced:true});
  assert.equal(shadow.visible,false);
  garden.update({...frame,beat:null});assert.equal(ball.visible,false);
});

import {swim,lakeFamily} from '../docs/walk3d/lake_family.js';
const lake=world.water.find(w=>w.n==='大湖');
function onLake(x,z,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
test('Dahu brood and ripples stay offshore and separated through a complete lap',()=>{
  for(let i=0;i<560;i++){
    const t=i/10;
    const ducks=[0,1,2,3].map(k=>swim(t,k));
    ducks.forEach((q,k)=>{
      for(const dx of [-.7,.7])for(const dz of [-.7,.7])assert.ok(onLake(q.x+dx,q.z+dz,lake.p));
      const prev=swim(t-.1,k);
      assert.ok(Math.hypot(prev.x-q.x,prev.z-q.z)<.075);
      for(const other of ducks.slice(0,k))assert.ok(Math.hypot(q.x-other.x,q.z-other.z)>.55);
    });
  }
});
test('Lake view eases in and returns without moving the underlying follow camera',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),cam=new T.PerspectiveCamera();
  const family=lakeFamily(T,scene,lake,onLake);
  assert.equal(lakeFamily(T,scene,null,onLake),null);
  cam.position.set(-69,18,-767);
  const start=cam.position.clone(),rotation=cam.quaternion.clone();
  let previous=start.clone();
  for(let i=0;i<350;i++){
    family.update(true,1/60,i>90,false);
    family.frame(cam,i<180,1/60,()=>{
      assert.ok(previous.distanceTo(cam.position)<1.4);
      previous.copy(cam.position);
      if(i===179)assert.ok(cam.position.distanceTo(start)>10);
    });
    assert.ok(cam.position.equals(start)&&cam.quaternion.equals(rotation));
  }
  assert.ok(previous.distanceTo(start)<.02);
  family.update(false,.016,false,false);
  assert.equal(family.group.visible,false);
});

import {windMap,lakeSurface} from '../docs/walk3d/lake_surface.js';
test('Lake ripples share one deterministic mipmapped texture and restore the original lake',{skip:!threePath},async()=>{
  const T=await import(threePath),original=new T.MeshPhongMaterial(),plane=new T.Mesh(new T.PlaneGeometry(),original);
  assert.equal(lakeSurface(T,null),null);
  const update=lakeSurface(T,plane),poses=[0,1,2,3].map(k=>swim(4,k));
  update(true,.016,false,false,poses);
  const water=plane.material,shader={uniforms:{},vertexShader:T.ShaderLib.phong.vertexShader,fragmentShader:T.ShaderLib.phong.fragmentShader};
  assert.notEqual(water,original);
  water.onBeforeCompile(shader);
  const {lakeWind,lakeWeather,lakeBirds}=shader.uniforms;
  assert.ok(lakeWind.value.generateMipmaps);
  assert.equal(lakeWind.value.image.data.length,128*128*4);
  const duplicate=windMap(T);
  assert.deepEqual(duplicate.image.data,lakeWind.value.image.data);
  assert.equal(lakeWind.value.wrapS,T.RepeatWrapping);
  assert.match(shader.fragmentShader,/outgoingLight=mix/);
  assert.ok(lakeWeather.value.w>0&&lakeWeather.value.w<.1);
  for(let i=0;i<180;i++)update(true,1/60,true,true,poses);
  assert.ok(lakeWeather.value.y>.99&&lakeWeather.value.z>.99);
  assert.equal(lakeBirds.value[2].y,poses[2].z);
  for(let i=0;i<180;i++)update(false,1/60,false,false);
  assert.equal(plane.material,original);
  update(true,.016,false,false,poses);assert.equal(plane.material,water);
  const fallback={vertexShader:'unchanged',fragmentShader:'unchanged'};
  water.onBeforeCompile(fallback);assert.equal(fallback.fragmentShader,'unchanged');
  duplicate.dispose();lakeWind.value.dispose();water.dispose();original.dispose();plane.geometry.dispose();
});

import {feeding} from '../docs/walk3d/lake_family.js';
test('Feeding slows the whole brood without reversing or jumping across repeated cycles',()=>{
  let last=feeding(0);
  for(let i=1;i<=60*75;i++){
    const pose=feeding(i/60),step=pose.travel-last.travel;
    assert.ok(step>.0019&&step<=1/60+1e-9);
    assert.ok(Math.abs(pose.probe-last.probe)<.05);
    const brood=[0,1,2,3].map(k=>swim(pose.travel,k));
    for(let k=1;k<4;k++)assert.ok(Math.hypot(brood[k].x-brood[k-1].x,brood[k].z-brood[k-1].z)>.55);
    last=pose;
  }
  assert.equal(feeding(5).slow,1);
  assert.ok(Math.abs(feeding(13).travel-(13-.88*2.3))<1e-9);
});
test('The bill dips into the water and contact rings expand in place then disappear',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene();
  const family=lakeFamily(T,scene,lake,onLake),head=scene.getObjectByName('Dabbling head');
  const rings=scene.getObjectByName('Bill ripples'),m=new T.Matrix4();
  const bill=()=>head.localToWorld(new T.Vector3(0,.12,.292));
  const centre=new T.Vector3();
  let radius=0;
  for(let frame=1;frame<=420;frame++){
    family.update(true,1/60,false,false);
    if(frame===180||frame===420){
      assert.ok(bill().y>15.82);assert.equal(rings.visible,false);
    }
    if(frame===300||frame===320){
      const tip=bill();
      assert.ok(tip.y<15.6);
      rings.getMatrixAt(0,m);
      const point=new T.Vector3().setFromMatrixPosition(m);
      if(!radius)centre.copy(point);
      assert.ok(point.distanceTo(centre)<.0001);
      assert.ok(m.elements[0]>radius);radius=m.elements[0];
      assert.ok(Math.hypot(tip.x-point.x,tip.z-point.z)<.15);
    }
  }
});

import {fetchCamera} from '../docs/walk3d/fetch_camera.js';
test('Park close view keeps both throws in frame and clears dogs, owner and benches',{skip:!threePath},async()=>{
  const T=await import(threePath),p=new T.Vector3(-66,16,-766.4);
  const camera=new T.PerspectiveCamera(56,1376/1032,.1,820),lens=fetchCamera(T);
  const dogs=[new T.Group(),new T.Group()];
  camera.position.copy(p).add(new T.Vector3(0,3,-6));camera.lookAt(p);
  const start=camera.position.clone(),base=camera.quaternion.clone();
  let last,rotation;
  for(let i=0;i<PLAY_SECONDS*60;i++){
    const beat=parkBeat(i/60);
    dogs.forEach((dog,k)=>{
      const q=parkDog(p,k,beat);
      dog.position.lerp(new T.Vector3(q.x,p.y,q.z),i?-Math.expm1(-7/60):1);
    });
    lens.frame(camera,true,beat,dogs,1/60,()=>{
      camera.updateMatrixWorld();
      const v=camera.position;
      if(i>75){
        assert.ok(Math.hypot(v.x-p.x,v.z-p.z)>1.35);
        assert.ok(Math.hypot(Math.abs(v.x-p.x)-4.8,Math.max(0,Math.abs(v.z-p.z-2.8)-.85))>.45);
        for(const {position:q} of dogs)assert.ok(Math.hypot(q.x-v.x,q.z-v.z)>.56);
        assert.ok(last.distanceTo(v)<.15);
        assert.ok(rotation.angleTo(camera.quaternion)<.11);
        const dog=dogs[beat.round].position.clone();
        dog.y+=.24;dog.project(camera);
        assert.ok(Math.max(Math.abs(dog.x),Math.abs(dog.y))<.65);
        if(beat.t>=1.5&&beat.t<=3.8){
          const ball=new T.Vector3(p.x+(beat.round?-1:1)*(.25+2.74*beat.toss),
            p.y+beat.lift+BALL_RADIUS,p.z+3.87*beat.toss).project(camera);
          assert.ok(Math.max(Math.abs(ball.x),Math.abs(ball.y))<.91&&ball.z<1);
        }
      }
      last=v.clone();rotation=camera.quaternion.clone();
    });
    assert.ok(camera.position.equals(start)&&camera.quaternion.equals(base));
  }
  for(let i=0;i<120;i++)lens.frame(camera,false,null,dogs,1/60,()=>{last=camera.position.clone();});
  assert.ok(last.equals(start));
  lens.reset();
  lens.frame(camera,false,null,dogs,1/60,()=>assert.ok(camera.position.equals(start)));
});

test('Fetch meadow keeps tall flowers out of both runs and respects reduced quality',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>0,space);
  const turf=scene.getObjectByName('Fetch meadow'),pos=turf.geometry.attributes.position;
  assert.ok(pos.count/3<10000);
  const flowers=[0,0];
  const runs=[0,1].map(k=>{
    const start=parkDog(p,k,parkBeat(k*8)),end=parkDog(p,k,parkBeat(k*8+4));
    return measurePath([[start.x,start.z],[end.x,end.z]]);
  });
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)-p.x,v=pos.getZ(i)-p.z;
    assert.ok(Math.abs(u)>1.46);
    if(pos.getY(i)<.08)continue;
    flowers[Number(u<0)]++;
    for(const run of runs){
      assert.ok(projectPath(run,[pos.getX(i),pos.getZ(i)]).distance>.35);
    }
  }
  assert.ok(flowers.every(n=>n>100));
  garden.update({enabled:true,p,dt:.016,beat:null,dogs:[],dark:false,rain:false,reduced:true});
  assert.equal(turf.visible,false);
});

import {playFloor} from '../docs/walk3d/park_game.js';
test('Both jaws open ahead of pickup, meet the grounded ball, lift it and reset on interruption',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const ground=()=>0,pathFloor=()=>.125;
  const garden=buildGarden(T,scene,{sample:()=>p},ground,pathFloor,space);
  const dogs=[42,40].map((h,i)=>makeDogRig(T,{id:'狗-'+(i+1),h}).root);
  const ball=scene.getObjectByName('Fetch ball'),mouth=new T.Vector3();
  const frame={enabled:true,p,dt:1/60,dogs,dark:false,rain:false,reduced:true};
  for(const [k,dog] of dogs.entries()){
    dog.scale.setScalar(.01);
    const head=dog.getObjectByName('head'),mesh=head.children.find(m=>m.userData.mergedRanges?.['lower-jaw']);
    const [start,end]=mesh.userData.mergedRanges['lower-jaw'];
    const chin=()=>mesh.geometry.attributes.position.array.slice(start*3,end*3);
    const rest=chin();
    let last;
    const smooth=parkDog(p,k,parkBeat(8*k+2.4));
    for(let i=144;i<=275;i++){
      const beat=parkBeat(8*k+i/60),q=parkDog(p,k,beat);
      const blend=1-Math.exp(-frame.dt*7);
      smooth.x+=(q.x-smooth.x)*blend;smooth.z+=(q.z-smooth.z)*blend;
      dog.position.set(smooth.x,playFloor(smooth.x,smooth.z,p.x,pathFloor,ground),smooth.z);
      dog.rotation.y=Math.atan2(-q.dz,q.dx);
      dog.userData.update(frame.dt,{state:beat.collect?'eat':'chase',speed:beat.collect?0:100,phase:i/12});
      garden.update({...frame,beat});
      if(i===225){
        assert.ok(beat.jaw>.95&&beat.carry===0);
        const open=chin();assert.ok(rest.some((v,j)=>j%3===1&&v-open[j]>3));
      }
      if(i>=237)assert.ok(ball.position.distanceTo(carryPoint(dog,mouth))<1e-5,JSON.stringify({k,i,mouth,ball:ball.position,head:head.position}));
      if(i>=222&&i<=243)assert.ok(Math.abs(ball.position.y-BALL_RADIUS-.024)<1e-6);
      if(last&&i>=209)assert.ok(last.distanceTo(ball.position)<.055);
      last=ball.position.clone();
    }
    assert.ok(ball.position.y>.16);
    garden.update({...frame,beat:null});
    assert.deepEqual(chin(),rest);
  }
});

import {prepareBite} from '../docs/walk3d/park_game.js';
import {sculptFace} from '../docs/dog_naturals.js';
test('Streamed heads open their actual jaws without losing ear flex or changing the shared geometry',{skip:!threePath},async()=>{
  const T=await import(threePath);
  for(const id of ['maji','sara']){
    const bytes=readFileSync(new URL('../docs/assets/dogs/'+id+'-sculpt-v3.glb',import.meta.url));
    const end=20+bytes.readUInt32LE(12),data=JSON.parse(bytes.toString('utf8',20,end));
    const head=new T.Group(),mesh=new T.Mesh(),node=data.nodes.find(n=>n.name==='head');
    const attr=data.accessors[data.meshes[node.mesh].primitives[0].attributes.POSITION];
    const start=end+8+data.bufferViews[attr.bufferView].byteOffset+(attr.byteOffset||0);
    const rest=new Float32Array(bytes.buffer,bytes.byteOffset+start,attr.count*3);
    mesh.geometry.setAttribute('position',new T.Float32BufferAttribute(rest,3));
    const shared=mesh.geometry;
    prepareBite(head,1); // model is still loading
    const flex=head.userData.flex=sculptFace(mesh);
    const pos=mesh.geometry.attributes.position.array;
    prepareBite(head,1);
    head.userData.flex(.5,0);
    assert.ok(pos.some((v,i)=>i%3===1&&rest[i]-v>2));
    assert.ok(pos.some((v,i)=>i%3===0&&v-rest[i]>.1));
    prepareBite(head,0);
    assert.equal(head.userData.flex,flex);
    flex(0,0);
    assert.deepEqual(pos,rest);
    assert.deepEqual(shared.attributes.position.array,rest);
  }
});

import {RELEASE,releaseFlight} from '../docs/walk3d/park_game.js';
test('Released ball falls under gravity, rebounds once, then rolls to rest',()=>{
  for(const height of [.12,.2,.28]){
    const hit=Math.sqrt(2*height/9.81),end=hit*1.84;
    assert.equal(releaseFlight(0,height).lift,height);
    assert.ok(Math.abs(releaseFlight(hit,height).lift)<1e-8);
    assert.ok(Math.abs(releaseFlight(hit*1.42,height).lift-height*.42**2)<1e-8);
    assert.ok(releaseFlight(end,height).lift<1e-8);
    assert.deepEqual(releaseFlight(end+.28,height),releaseFlight(2,height));
    let prev=releaseFlight(0,height);
    for(let i=1;i<=120;i++){
      const next=releaseFlight(i/120,height);
      assert.ok(next.lift>=0&&Math.abs(next.lift-prev.lift)<.021);
      assert.ok(next.travel>=prev.travel&&next.travel-prev.travel<.005);
      prev=next;
    }
  }
});
test('Both dogs release at the muzzle and the ball stays independent of the turning head',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>0,space,new T.Texture());
  const dogs=[42,40].map((h,i)=>makeDogRig(T,{id:'狗-'+(i+1),h}).root);
  const frame={enabled:true,p,dt:1/60,dogs,dark:false,rain:false,reduced:false};
  const ball=scene.getObjectByName('Fetch ball'),shadow=scene.getObjectByName('Fetch contact');
  for(const [k,dog] of dogs.entries()){
    dog.scale.setScalar(.01);
    let launch,rest;
    for(let i=-2;i<=46;i++){
      const beat=parkBeat(k*8+RELEASE+i/60),q=parkDog(p,k,beat);
      dog.position.set(q.x,0,q.z);dog.rotation.y=Math.atan2(-q.dz,q.dx);
      dog.userData.update(frame.dt,{state:'stand'});
      if(i>1)dog.getObjectByName('head').rotation.y+=.6;
      garden.update({...frame,beat});
      if(i<=0){
        launch=carryPoint(dog,new T.Vector3());
        assert.ok(ball.position.distanceTo(launch)<1e-6&&beat.jaw>.85);
        continue;
      }
      const {lift,travel}=releaseFlight(i/60,launch.y-BALL_RADIUS);
      assert.ok(Math.abs(ball.position.y-BALL_RADIUS-lift)<1e-6,JSON.stringify({k,i,t:beat.t,lift,y:ball.position.y}));
      assert.ok(Math.abs(ball.position.x-launch.x+(k?-1:1)*.6*travel)<1e-6);
      assert.ok(ball.position.distanceTo(p)>.25);
      assert.equal(shadow.position.x,ball.position.x);
      if(i===44)rest=ball.position.clone();
      if(i>44)assert.ok(rest.distanceTo(ball.position)<1e-6);
    }
  }
});

import {footShadows} from '../docs/walk3d/foot_shadows.js';
test('Shoe and paw contacts share one draw, soften on lift and hide with their actors',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),mask=new T.Texture();
  const dogs=[42,40].map((h,i)=>{
    const dog=makeDogRig(T,{id:'狗-'+(i+1),h}).root;
    dog.position.set(i?-.7:.7,1.2,2);dog.scale.setScalar(.01);
    dog.userData.update(1/60,{state:'stand',standImmediate:true});
    return dog;
  });
  const owner={root:new T.Group(),feet:[new T.Bone(),new T.Bone()]};
  owner.root.position.y=1.2;
  owner.root.add(...owner.feet);
  owner.feet.forEach((f,i)=>f.position.set(i?-.14:.14,.08,0));
  owner.root.updateMatrixWorld(true);
  const draw=footShadows(T,scene,mask,dogs),dir=new T.Vector3(0,0,-1);
  draw(true,owner,dir);
  const mesh=scene.getObjectByName('Sole and paw contact'),g=mesh.geometry;
  assert.equal(scene.children.length,1);
  assert.equal(mesh.material.map,mask);
  assert.equal(g.drawRange.count,60);
  const pos=g.attributes.position,alpha=g.attributes.color;
  for(let i=0;i<40;i++)assert.ok(Math.abs(pos.getY(i)-1.206)<1e-5);
  assert.ok(pos.getX(8)>.4&&pos.getX(24)<-.4);
  for(let i=0;i<=10;i++){
    owner.feet[0].position.y=.085+i*.008;
    owner.root.updateMatrixWorld(true);
    draw(true,owner,dir);
    const t=1-i*.008/.09;
    assert.ok(Math.abs(alpha.getW(0)-t*t*(3-2*t))<1e-5);
  }
  owner.root.visible=false;dogs[1].visible=false;
  draw(true,owner,dir);
  assert.equal(g.drawRange.count,24);
  const hip=dogs[0].getObjectByName('front-near-hip');
  hip.position.y+=10;
  draw(true,owner,dir);
  assert.equal(g.drawRange.count,18);
  draw(false,owner,dir);
  assert.equal(mesh.visible,false);
  assert.equal(g.drawRange.count,0);
});

import {stonePattern,pavingStrip,parkPaving} from '../docs/walk3d/park_paving.js';
test('Stone courses alternate half tiles, with both border courses inside the canvas',()=>{
  const strokes=[];
  stonePattern({fillRect(x,y,w,h){
    if(w<=2)return;
    assert.ok(x>=0&&y>=0&&x+w<=512&&y+h<=512);
    strokes.push([x,y,w,h]);
  }});
  assert.deepEqual(strokes.filter(a=>a[3]===62&&a[1]===1).map(a=>a[2]),[110,110,110,110]);
  assert.deepEqual(strokes.filter(a=>a[3]===62&&a[1]===65).map(a=>a[2]),[54,110,110,110,54]);
  assert.equal(strokes.filter(a=>a[3]===126).length,8);
});
test('Paving follows the mapped centre through bends with upward faces and continuous courses',{skip:!threePath},async()=>{
  const T=await import(threePath),road=world.roads.find(r=>r.k==='footway'&&r.p.some(([x,z])=>x===lawn[0]&&z===lawn[1]));
  const index=road.p.findIndex(([x,z])=>x===lawn[0]&&z===lawn[1]);
  const ground=(x,z)=>16+x*.01-z*.002;
  const g=pavingStrip(T,road,index,ground),{position,uv,normal}=g.attributes;
  const knots=road.p.slice(index-2,index+5),line=measurePath(knots);
  assert.equal(g.index.count,(position.count/2-1)*6);
  assert.ok(g.index.count/3<180);
  for(let i=0;i<position.count;i+=2){
    const a=new T.Vector3().fromBufferAttribute(position,i),b=new T.Vector3().fromBufferAttribute(position,i+1);
    assert.ok(Math.abs(a.y-ground(a.x,a.z)-.074)<1e-5);
    assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-road.w)<.025);
    assert.ok(normal.getY(i)>.99&&normal.getY(i+1)>.99);
    const distance=uv.getY(i)*road.w,q=pathPoint(line,distance);
    assert.ok(Math.hypot((a.x+b.x)/2-q.x,(a.z+b.z)/2-q.z)<.0001);
    assert.equal(uv.getY(i),uv.getY(i+1));
    if(i)assert.ok(uv.getY(i)>uv.getY(i-2));
  }
  assert.equal(parkPaving(T,[],{x:0,z:0},ground),null);
});

test('Paving loads only near the park at full quality and fades back to the original path',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>0,space,null,world.roads);
  const frame={enabled:true,p,dt:1/60,beat:null,dogs:[],dark:false,rain:false,reduced:true};
  const original=globalThis.document;
  let canvases=0;
  try{
    globalThis.document={createElement(){canvases++;return {getContext:()=>({fillRect(){}})};}};
    garden.update(frame);
    garden.update({...frame,reduced:false,p:new T.Vector3()});
    await import('../docs/walk3d/park_paving.js');
    assert.equal(canvases,0);
    garden.update({...frame,reduced:false});
    await import('../docs/walk3d/park_paving.js');
    const paving=scene.getObjectByName('Lakeside paving');
    assert.ok(paving&&!paving.visible);
    garden.update({...frame,reduced:false});
    assert.ok(paving.visible&&paving.material.opacity<.15);
    for(let i=0;i<75;i++)garden.update({...frame,reduced:false});
    assert.ok(paving.material.opacity>.999);
    for(let i=0;i<75;i++)garden.update(frame);
    assert.equal(paving.visible,false);
    assert.equal(canvases,1);
  }finally{
    if(original===undefined)delete globalThis.document;
    else globalThis.document=original;
  }
});

import {gardenShade} from '../docs/walk3d/garden_shade.js';
test('Garden light fades between directional shade, rain and lamp pools and disables on low quality',{skip:!threePath},async()=>{
  const T=await import(threePath),meadow={x:lawn[0],z:lawn[1]},ground=(x,z)=>15+x*.02-z*.01;
  const original=globalThis.document;
  const poles=[];
  const ctx={setTransform(){},beginPath(){},fill(){},moveTo(){},lineTo(){},stroke(){},
    ellipse(x,z,w){if(w===.19)poles.push([x,z]);}};
  try{
    globalThis.document={createElement:()=>({getContext:()=>null})};
    assert.equal(gardenShade(T,meadow,ground,[]),null);
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    const {root,update}=gardenShade(T,meadow,ground,[[-4,10],[5,11],[-8,14],[10,9]]);
    const shade=root.getObjectByName('Canopy and bench shadows'),lights=root.getObjectByName('Lantern pools');
    assert.deepEqual(poles,[[-4.8,4.6],[4.8,4.6]]);
    assert.equal(root.visible,false);
    update(1/60,false,0,0);
    assert.ok(shade.material.opacity>0&&shade.material.opacity<.06);
    for(let i=0;i<90;i++)update(1/60,false,0,0);
    assert.equal(lights.visible,false);
    const sunny=shade.material.opacity;
    update(1/60,false,0,1);
    assert.ok(shade.material.opacity<sunny*.5);
    update(1/60,false,1,0);
    assert.ok(lights.visible&&lights.material.opacity>.45&&!shade.visible);
    assert.ok(lights.geometry.index.count<shade.geometry.index.count*.25);
    const {position,uv,color}=shade.geometry.attributes;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i),rise=position.getY(i)-ground(x,z);
      assert.ok(rise>0&&rise<.09);
      assert.ok(Math.abs(uv.getY(i)*16+meadow.z-z)<.0001);
      if(color.getX(i)>.1)assert.ok(Math.hypot(Math.abs(x-meadow.x)-4.8,z-meadow.z-4.6)<2.4);
    }
    for(let i=0;i<90;i++)update(1/60,true,1,0);
    assert.equal(root.visible,false);
  }finally{
    if(original===undefined)delete globalThis.document;
    else globalThis.document=original;
  }
});

import {craftGeometry,timber,parkCraft} from '../docs/walk3d/park_craft.js';
test('Bench grain is deterministic and leaves an untinted region for metalwork',()=>{
  function sample(){
    const points=[];
    timber({fillRect(){},beginPath(){},stroke(){},ellipse(){},lineTo(x,y){
      assert.ok(y>=0&&y<233);
      if(points.length<40)points.push([x,y]);
    }});
    return points;
  }
  const points=sample();
  assert.equal(points.length,40);
  assert.deepEqual(points,sample());
});
test('Both park fittings share a mesh outside the fetch corridor and keep the seat span',{skip:!threePath},async()=>{
  const T=await import(threePath),meadow={x:lawn[0],z:lawn[1]};
  const geometry=craftGeometry(T,meadow,()=>0);
  const {position,uv}=geometry.attributes;
  assert.equal(position.count,uv.count);
  assert.ok(position.count/3<2400);
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)-meadow.x),z=position.getZ(i)-meadow.z;
    assert.ok(x>4.4&&x<5.2&&z>1.7&&z<4.9);
    if(i<16*6){
      assert.ok(Math.abs(Math.abs(z-2.8)-1.05)<.0001);
      assert.ok(uv.getY(i)<.88);
    }else assert.ok(uv.getY(i)>.9);
  }
  const original=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>null})};
    assert.equal(parkCraft(T,meadow,()=>0),null);
  }finally{
    if(original===undefined)delete globalThis.document;
    else globalThis.document=original;
  }
});

import {lakeLilies,lilyBeds} from '../docs/walk3d/lake_lilies.js';
test('Water lilies leave room for the whole brood and the feeding rings throughout a lap',()=>{
  for(const [x,z,s] of lilyBeds){
    for(const dx of [-.47,.47])for(const dz of [-.47,.47])assert.ok(onLake(x+dx,z+dz,lake.p));
    for(let i=0;i<560;i++){
      for(let j=0;j<4;j++){
        const q=swim(i/10,j);
        assert.ok(Math.hypot(q.x-x,q.z-z)>.41*s+.77);
        if(!j)assert.ok(Math.hypot(q.x+.406*Math.sin(q.yaw)-x,q.z+.406*Math.cos(q.yaw)-z)>.41*s+.75);
      }
    }
  }
});
test('Cove flowers fold smoothly at night while the pads stay afloat and stationary',{skip:!threePath},async()=>{
  const T=await import(threePath);
  assert.equal(lakeLilies(T,lake,()=>false),null);
  const {mesh,update}=lakeLilies(T,lake,onLake);
  const {position}=mesh.geometry.attributes,fold=mesh.geometry.morphAttributes.position[0];
  assert.equal(position.count,fold.count);
  assert.ok(position.count/3<2300);
  let moving=0;
  for(let i=0;i<position.count;i++){
    assert.ok(position.getY(i)>.005&&fold.getY(i)>.005);
    assert.ok(onLake(position.getX(i),position.getZ(i),lake.p));
    if(position.getY(i)<.03)assert.equal(position.getY(i),fold.getY(i));
    if(fold.getY(i)>position.getY(i))moving++;
  }
  assert.ok(moving>1000);
  for(const [night,rain,goal] of [[true,false,1],[false,true,.26],[false,false,0]]){
    for(let i=0;i<240;i++){
      const before=mesh.morphTargetInfluences[0];
      update(1/60,night,rain);
      assert.ok(Math.abs(mesh.morphTargetInfluences[0]-before)<.033);
      assert.ok(Math.abs(mesh.position.y)<=.004);
    }
    assert.ok(Math.abs(mesh.morphTargetInfluences[0]-goal)<.001);
  }
});

test('Reflected head and bill follow the animated adult through feeding and a full turn',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),plane=new T.Mesh(new T.PlaneGeometry(),new T.MeshPhongMaterial());
  plane.name='reflection-water';scene.add(plane);
  const family=lakeFamily(T,scene,{...lake,id:plane.name},onLake);
  await import('../docs/walk3d/lake_surface.js');
  const head=scene.getObjectByName('Dabbling head'),axis=new T.Vector3(0,1,0);
  const shader={uniforms:{},vertexShader:T.ShaderLib.phong.vertexShader,fragmentShader:T.ShaderLib.phong.fragmentShader};
  for(let frame=1;frame<=700;frame++){
    family.update(true,.1,false,false);
    if(frame===1)plane.material.onBeforeCompile(shader);
    const {lakeFacing,lakeBirds,duckHead,duckBill}=shader.uniforms;
    const {travel}=feeding(frame*.1);
    for(let k=0;k<4;k++){
      const q=swim(travel,k),f=lakeFacing.value[k];
      assert.ok(Math.abs(Math.sin(q.yaw)-f.x)<1e-6&&Math.abs(Math.cos(q.yaw)-f.y)<1e-6);
      assert.ok(Math.abs(f.z-q.bob)<1e-6);
      assert.ok(Math.hypot(q.x-lakeBirds.value[k].x,q.z-lakeBirds.value[k].y)<1e-6);
    }
    for(const [part,y,z] of [[duckHead,.309,.194],[duckBill,.28,.339]]){
      const projected=part.value.clone().applyAxisAngle(axis,swim(travel).yaw)
        .add(head.parent.position).add(family.group.position);
      const actual=head.localToWorld(new T.Vector3(0,y-.16,z-.144));
      assert.ok(actual.distanceTo(projected)<1e-6);
    }
  }
  assert.equal((shader.fragmentShader.match(/uniform sampler2D lake/g)||[]).length,1);
});

import {coveRain} from '../docs/walk3d/lake_rain.js';
test('Rain impacts stay on the lake, expand at fixed centres and fade away on clearing',{skip:!threePath},async()=>{
  const T=await import(threePath),{mesh,update}=coveRain(T,lake,onLake);
  const frame=t=>[0,1,2,3].map(k=>swim(t,k));
  const {position,color}=mesh.geometry.attributes;
  const sample=i=>new T.Vector3().fromBufferAttribute(position,i);
  assert.equal(mesh.material.map,null);
  assert.equal(mesh.visible,false);
  const poses=frame(0);
  update(.01,true,false,poses);
  const count=mesh.geometry.drawRange.count/114;
  assert.ok(count>70&&count<=180);
  let index=-1;
  for(let i=0;i<count;i++){
    const j=i*42;
    for(let k=0;k<36;k++){
      const p=sample(j+k);
      assert.ok(onLake(p.x,p.z,lake.p));
      assert.ok(color.getW(j+k)>=0&&color.getW(j+k)<=1);
      for(const [x,z,s] of lilyBeds)assert.ok(Math.hypot(x-p.x,z-p.z)>.41*s);
    }
    if(color.getW(j+36)>.3)index=j;
  }
  assert.ok(index>=0);
  const centre=()=>sample(index).lerp(sample(index+18),.5);
  const start=centre(),radius=sample(index).distanceTo(start);
  update(.02,true,false,frame(.02));
  assert.ok(centre().distanceTo(start)<.0001);
  assert.ok(sample(index).distanceTo(start)>radius);
  for(let i=0;i<120;i++)update(1/60,true,false,frame(i/60));
  const day=mesh.material.opacity;
  for(let i=0;i<90;i++)update(1/60,true,true,frame(2+i/60));
  assert.ok(mesh.material.opacity<day*.7);
  for(let i=0;i<120;i++)update(1/60,false,true,frame(4+i/60));
  assert.equal(mesh.visible,false);
});

test('Folded wings stay bilateral and share one material across the diving head and brood',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene();
  const family=lakeFamily(T,scene,lake,onLake);
  const young=scene.getObjectByName('Dahu ducklings'),head=scene.getObjectByName('Dabbling head');
  const adult=head.parent;
  assert.ok(young.isInstancedMesh&&young.count===3);
  assert.equal(young.material,adult.material);
  assert.equal(head.material,adult.material);
  assert.equal(young.material.map,null);
  const triangles=m=>m.geometry.attributes.position.count/3;
  assert.ok(triangles(adult)+triangles(head)<3000&&triangles(young)<3000);
  const {position,color}=adult.geometry.attributes,blue=new T.Color(0x3055ae);
  const sides=new Set();
  for(let i=0;i<position.count;i++){
    if(new T.Color().fromBufferAttribute(color,i).getHex()!==blue.getHex())continue;
    assert.ok(position.getY(i)>0&&position.getZ(i)<0);
    sides.add(Math.sign(position.getX(i)));
  }
  assert.deepEqual(sides,new Set([-1,1]));
  const mesh=young.geometry;
  for(let i=0;i<330;i++)family.update(true,1/60,false,false);
  assert.equal(young.geometry,mesh);
});

test('Ducklings glance in sequence without neck drift or detached bill reflections',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene();
  const plane=new T.Mesh(new T.PlaneGeometry(),new T.MeshPhongMaterial());
  plane.name='glance-water';scene.add(plane);
  const family=lakeFamily(T,scene,{...lake,id:plane.name},onLake);
  await import('../docs/walk3d/lake_surface.js');
  const heads=scene.getObjectByName('Duckling glances'),bodies=scene.getObjectByName('Dahu ducklings');
  assert.ok(heads.isInstancedMesh&&heads.count===3&&heads.material===bodies.material);
  assert.ok((heads.geometry.attributes.position.count+bodies.geometry.attributes.position.count)/3<3000);
  const shader={uniforms:{},vertexShader:T.ShaderLib.phong.vertexShader,fragmentShader:T.ShaderLib.phong.fragmentShader};
  const h=new T.Matrix4(),b=new T.Matrix4(),axis=new T.Vector3(0,1,0);
  const previous=[0,0,0],peaks=[0,0,0],times=[0,0,0];
  for(let f=1;f<=26*60;f++){
    family.update(true,1/60,false,false);
    if(f===1)plane.material.onBeforeCompile(shader);
    for(let i=0;i<3;i++){
      heads.getMatrixAt(i,h);bodies.getMatrixAt(i,b);
      const neck=new T.Vector3(0,.16,.144).applyMatrix4(b);
      assert.ok(neck.distanceTo(new T.Vector3().setFromMatrixPosition(h))<.0001);
      const q=swim(feeding(f/60).travel,i+1);
      for(const [key,y,z] of [['chickHeads',.149,.05],['chickBills',.12,.195]]){
        const reflected=shader.uniforms[key].value[i+1].clone().multiplyScalar(.56)
          .applyAxisAngle(axis,q.yaw).add(new T.Vector3(q.x,q.bob,q.z));
        assert.ok(reflected.distanceTo(new T.Vector3(0,y,z).applyMatrix4(h))<.0001);
      }
      const dir=new T.Vector3(0,0,1).transformDirection(h).applyAxisAngle(axis,-q.yaw);
      const yaw=Math.atan2(dir.x,dir.z);
      assert.ok(Math.abs(yaw-previous[i])<.055);
      previous[i]=yaw;
      if(f<=780&&Math.abs(yaw)>peaks[i]){peaks[i]=Math.abs(yaw);times[i]=f;}
      if(f===780||f===1560)assert.ok(Math.abs(yaw)<.001);
    }
  }
  assert.ok(peaks[0]>2&&peaks[1]>1.8&&peaks[2]>.5&&peaks[2]<.7);
  assert.ok(times[0]<times[1]&&times[1]<times[2]);
});

import {skimmerPose} from '../docs/walk3d/lake_dragonflies.js';
test('Skimmers settle on pad centres, fly clear of petals and loop without a jump',()=>{
  for(const index of [4,6,9]){
    const [x,z,scale]=lilyBeds[index],angle=index*2.4;
    const bed={x,z,scale,angle};
    let previous=skimmerPose({},0,bed);
    for(let frame=1;frame<=1200;frame++){
      const p=skimmerPose({},frame/60,bed);
      const gap=Math.hypot(p.x-previous.x,p.z-previous.z,p.y-previous.y);
      assert.ok(gap<.013);
      assert.ok(Math.abs(p.flap-previous.flap)<.45);
      assert.ok(onLake(p.x,p.z,lake.p));
      assert.ok(Math.hypot(p.x-x,p.z-z)>=.245*scale-1e-6);
      if(frame%600<=120){
        assert.ok(Math.abs(p.y-.021-.018)<1e-6);
        assert.ok(Math.hypot(p.x-x-.245*scale*Math.cos(angle),p.z-z-.245*scale*Math.sin(angle))<1e-6);
      }
      previous=p;
    }
  }
});

test('Three skimmers and their shadows share one buffer and fade out in rain or at night',{skip:!threePath},async()=>{
  const T=await import(threePath),flowers=lakeLilies(T,lake,onLake);
  const bugs=flowers.mesh.getObjectByName('Lily skimmers');
  assert.ok(bugs.material.forceSinglePass&&bugs.material.transparent);
  assert.equal(bugs.material.map,null);
  const {position}=bugs.geometry.attributes,n=position.count/2;
  assert.ok(position.count/3<=600);
  for(let frame=0;frame<600;frame++){
    flowers.update(1/60,false,false);
    for(let i=0;i<n;i+=7){
      assert.ok(Math.abs(position.getY(i)-.011)<1e-6);
      assert.ok(position.getY(i+n)>.012);
      assert.ok(Math.hypot(position.getX(i)-position.getX(i+n),position.getZ(i)-position.getZ(i+n))<.09);
    }
  }
  for(const [night,rain] of [[true,false],[false,false],[false,true],[false,false]]){
    for(let frame=0;frame<150;frame++){
      const opacity=bugs.material.opacity;
      flowers.update(1/60,night,rain);
      assert.ok(Math.abs(opacity-bugs.material.opacity)<.05);
    }
    assert.equal(bugs.visible,!night&&!rain);
    assert.equal(bugs.geometry.attributes.position,position);
  }
});

test('Lily close-up is available only for the featured bed and dew follows the leaf surface',{skip:!threePath},async()=>{
  const T=await import(threePath);
  const other=lakeLilies(T,lake,(x,z)=>z<-766);
  assert.equal(other.hasCloseup,false);
  const flower=lakeLilies(T,lake,onLake);
  assert.ok(flower.hasCloseup);
  const dew=flower.mesh.getObjectByName('Pad veins and dew');
  const {position}=dew.geometry.attributes;
  assert.equal(dew.parent,flower.mesh);
  assert.ok(position.count/3<500);
  for(let i=0;i<position.count;i++){
    assert.ok(position.getY(i)>.017&&position.getY(i)<.045);
    assert.ok(onLake(position.getX(i),position.getZ(i),lake.p));
  }
});

test('Direct lily view and interrupted duck transitions preserve follow pose and ease above water',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const original=globalThis.document;
  let family;
  try{
    globalThis.document={};
    family=lakeFamily(T,scene,lake,onLake);
    await import('../docs/walk3d/lake_lilies.js');
  }finally{globalThis.document=original;}
  assert.ok(family.hasLilies);
  camera.position.set(-67,18,-767);
  const home=camera.position.clone(),rot=camera.quaternion.clone(),target=new T.Vector3(-54.36,16.17,-762.18);
  let last=home.clone(),previous=rot.clone();
  for(const [mode,count] of [['lilies',200],[true,170],['lilies',12],[true,9],['lilies',200],[false,200]]){
    for(let i=0;i<count;i++){
      family.update(true,1/60,false,false);
      family.frame(camera,mode,1/60,()=>{
        assert.ok(camera.position.y>15.9);
        assert.ok(camera.position.distanceTo(last)<1);
        assert.ok(camera.quaternion.angleTo(previous)<.16);
        last.copy(camera.position);previous.copy(camera.quaternion);
      });
      assert.ok(camera.position.equals(home)&&camera.quaternion.equals(rot));
    }
    if(count===200)assert.ok(last.distanceTo(mode?target:home)<.003);
  }
  assert.throws(()=>family.frame(camera,'lilies',1/60,()=>{throw Error('draw');}),/draw/);
  assert.ok(camera.position.equals(home)&&camera.quaternion.equals(rot));
});

import {runoffPose} from '../docs/walk3d/lake_runoff.js';
test('Lily rain strikes the sloping leaf, rolls over its rim and leaves a fixed impact',()=>{
  const path={mid:[0,.017,0],edge:[.12,.029,-.04]};
  let prev=runoffPose({},0,path);
  const impact=runoffPose({},1.146,path);
  assert.ok(impact.x>path.edge[0]&&impact.y<1e-6);
  for(let f=1;f<2400;f++){
    const t=f/1000,p=runoffPose({},t,path);
    assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<.0025);
    if(t>=.24&&t<=1.05)assert.ok(Math.abs(p.y-(.017+.012*p.x/.12))<1e-6);
    if(t>=1.146){
      assert.ok(Math.hypot(p.x-impact.x,p.z-impact.z)<1e-6);
      assert.ok(p.ring>=prev.ring);
    }
    prev=p;
  }
});

test('Rain on the close-up pads uses one lazy batch and keeps ripple height independent of leaf bob',{skip:!threePath},async()=>{
  const T=await import(threePath),flowers=lakeLilies(T,lake,onLake);
  const find=()=>flowers.mesh.getObjectByName('Lily rain and runoff');
  flowers.update(.016,false,false);
  assert.equal(find(),undefined);
  flowers.update(.016,false,true);
  const rain=find(),geo=rain.geometry,pos=geo.attributes.position;
  assert.ok(rain.material.forceSinglePass&&rain.material.map===null);
  let hits=0;
  for(const [night,wet,target] of [[false,true,1],[true,true,.45],[false,false,0],[false,true,1]]){
    for(let frame=0;frame<160;frame++){
      const prior=rain.material.opacity;
      flowers.update(1/60,night,wet);
      assert.ok(Math.abs(rain.material.opacity-prior)<.066);
      if(!rain.visible)continue;
      assert.ok(geo.drawRange.count<=pos.count&&geo.drawRange.count%3===0);
      for(let k=0;k<geo.drawRange.count;k+=3){
        const y=pos.getY(k);
        assert.ok(Number.isFinite(y)&&y>0&&y<.35);
        if(y===pos.getY(k+1)&&y===pos.getY(k+2)&&y<.015){
          assert.ok(Math.abs(y+flowers.mesh.position.y-.009)<1e-6);
          hits++;
        }
      }
    }
    assert.equal(find(),rain);
    assert.equal(rain.visible,wet);
    assert.ok(Math.abs(rain.material.opacity-target)<.001);
  }
  assert.ok(hits>1000);
});

import {fireflyPose,glintPoint} from '../docs/walk3d/lake_fireflies.js';
test('Fireflies glide smoothly and project onto the water between the eye and mirrored light',()=>{
  const bed={x:-53.76,z:-762.58,delay:0,scale:1};
  for(let i=0;i<6;i++){
    let p=fireflyPose({},0,bed,i),min=1,max=0;
    for(let f=1;f<=1200;f++){
      const next=fireflyPose({},f/60,bed,i);
      assert.ok(Math.hypot(next.x-p.x,next.y-p.y,next.z-p.z)<.006);
      assert.ok(Math.abs(next.light-p.light)<.04);
      assert.ok(next.y>.06&&onLake(next.x,next.z,lake.p));
      min=Math.min(min,next.light);max=Math.max(max,next.light);
      const eye={x:-54+Math.sin(f/60),y:16.17,z:-762.18};
      const point=glintPoint({},next,eye,15.6);
      for(const axis of ['x','z']){
        assert.ok(Math.abs((point[axis]-next[axis])*.57-(eye[axis]-point[axis])*next.y)<1e-9);
      }
      p=next;
    }
    assert.ok(min<.06&&max>.99);
  }
});

test('Night glints share one batch, stay at lake height and disappear in rain, daylight or at distance',{skip:!threePath},async()=>{
  const T=await import(threePath),flowers=lakeLilies(T,lake,onLake),cam=new T.PerspectiveCamera();
  const find=()=>flowers.mesh.getObjectByName('Firefly lanterns');
  flowers.update(.016,false,false);
  flowers.update(.016,true,true);
  assert.equal(find(),undefined);
  cam.position.set(-54.36,16.17,-762.18);cam.lookAt(-53.87,15.69,-762.62);
  flowers.update(.016,true,false);
  const lights=find(),geo=lights.geometry,pos=geo.attributes.position;
  assert.equal(lights.material.map,null);
  assert.ok(lights.material.forceSinglePass&&geo.index.count/3<1600);
  for(const [night,rain] of [[true,false],[true,true],[true,false],[false,false]]){
    for(let f=0;f<130;f++){
      const previous=lights.material.opacity;
      flowers.update(1/60,night,rain);flowers.frame(cam,15.6);
      assert.ok(Math.abs(lights.material.opacity-previous)<.05);
      if(lights.visible){
        assert.equal(geo.drawRange.count,geo.index.count);
        assert.ok(Math.abs(pos.getY(48)+flowers.mesh.position.y-.009)<1e-6);
        assert.ok(pos.getY(0)>.06);
      }
    }
    assert.equal(lights.visible,night&&!rain);
    assert.equal(find(),lights);
  }
  cam.position.x-=15;
  flowers.update(.1,true,false);flowers.frame(cam,15.6);
  assert.equal(geo.drawRange.count,0);
});

import {fetchReply} from '../docs/walk3d/park_game.js';
test('Both dogs respond after release, with no reward pose during pickup or carry',()=>{
  const p={x:0,z:0};
  for(const k of [0,1]){
    let last;
    for(let frame=0;frame<=960;frame++){
      const beat=parkBeat(frame/60),pose=fetchReply(k,beat);
      const q=parkDog(p,k,beat),base=parkDog(p,k,beat,false);
      if(k===beat.round){
        assert.deepEqual(q,base);
        if(beat.t<=7.08)assert.ok(Object.values(pose).every(x=>x===0));
        if(beat.t>7.34&&beat.t<7.44){
          assert.ok(pose.nod>.38&&Math.abs(pose.tilt)>.21);
          assert.ok(beat.carry===0&&beat.jaw===0);
        }
      }else if(beat.t>1.6&&beat.t<6.8){
        assert.ok(q.z-base.z>.2&&q.x*q.dx<0);
        assert.ok(base.dx*base.x>0);
      }
      if(last){
        // The active pickup pivot is covered separately. Only the waiting
        // dog gets a new shoulder turn, including its handoff at 8 seconds.
        if(k!==beat.round||beat.t===0)assert.ok(Math.hypot(q.dx-last.q.dx,q.dz-last.q.dz)<.05);
        for(const key of ['nod','tilt','wag','weight']){
          assert.ok(Math.abs(last.pose[key]-pose[key])<.11,key);
        }
      }
      last={pose,q};
    }
    assert.equal(last.pose.weight,0);
  }
});
test('Waiting dogs lift their gaze at the apex, lower it at pickup and perk up for the handoff',()=>{
  for(const k of [0,1]){
    const reaction=t=>fetchReply(k,parkBeat((1-k)*8+t));
    assert.ok(reaction(2.1).nod>.45);
    assert.ok(reaction(3.85).nod<0);
    assert.ok(reaction(6.9).nod>.29);
    assert.ok(Math.abs(reaction(6.9).tilt)>.24);
  }
});

import {throwPose,throwContact,heldSize,THROW_AT} from '../docs/walk3d/fetch_throw.js';
test('Outdoor throw swaps hands, releases smoothly and keeps fallback size and reach',{skip:!threePath},async()=>{
  const T=await import(threePath);
  assert.equal(throwPose(T,null),undefined);
  for(const k of [0,1]){
    let last;
    for(let i=0;i<=180;i++){
      const beat=parkBeat(8*k+i/60),pose=throwPose(T,beat),r=pose?.reaches[0];
      assert.equal(heldSize(beat,null),beat.size);
      if(i<=30||i>=153)assert.equal(pose,undefined);
      if(!r)continue;
      assert.equal(r.side,k?'R':'L');
      assert.equal(Math.sign(r.target.x),k?-1:1);
      if(last){
        assert.ok(r.target.distanceTo(last.target)<4.1);
        assert.ok(Math.abs(r.weight-last.weight)<.055);
        assert.ok(Math.abs(r.grip-last.grip)<.16);
      }
      if(i===80)assert.ok(r.grip===1&&r.target.z<0&&heldSize(beat,true)===1);
      if(i===108)assert.ok(r.grip<.2&&r.target.z>45);
      last=r;
    }
  }
});

test('Throw departs from the active palm and ignores hand motion until the original first bounce',{skip:!threePath},async()=>{
  const T=await import(threePath),apply=throwContact(T),origin=new T.Vector3(-66,15,-766);
  const v=new T.Vector3();
  for(const k of [0,1]){
    const hand=origin.clone().add(new T.Vector3(k?-.42:.42,1.18,.36));
    let previous;
    for(let frame=-10;frame<=80;frame++){
      const beat=parkBeat(k*8+THROW_AT+frame/60);
      v.copy(origin).add(new T.Vector3((k?-1:1)*(.25+2.685*beat.toss),.055+beat.lift,3.795*beat.toss));
      const raw=v.clone();
      apply(v,beat,frame<=1?hand:origin,origin);
      if(frame<=0)assert.ok(v.distanceTo(hand)<1e-6);
      if(frame>0&&frame<64){
        const factor=1-frame/60/1.06;
        assert.ok(Math.abs(v.z-raw.z-.36*factor)<1e-6);
        assert.ok(Math.abs(v.y-raw.y-.205*factor)<1e-6);
      }
      if(frame>=64)assert.ok(v.equals(raw));
      if(previous)assert.ok(v.distanceTo(previous)<.14);
      previous=v.clone();
    }
  }
});

test('Mirrored throws cup the ball at the real fingertips, lift above the chest and follow through',{skip:!threePath},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createWalkAvatar}=await import('../docs/walk3d/owner_avatar.js');
  const {THREE:T,avatar,bone}=await load();
  const fallback=new T.Group();
  fallback.userData.pose=()=>{};
  const owner=createWalkAvatar({THREE:T,scene:new T.Scene(),fallback,
    createRig:()=>({root:avatar.root,load:async()=>{},update:avatar.update})});
  const frame={position:new T.Vector3(),direction:new T.Vector3(.046,0,1).normalize(),
    visible:true,walking:false,dt:1/60,walkDistance:0,playback:2};
  owner.update(frame);
  await Promise.resolve();
  for(const k of [0,1]){
    const side=k?'r':'l',palm=bone('palm'+side);
    let previous,rotation,release;
    for(let i=0;i<=165;i++){
      const beat=parkBeat(8*k+i/60),hands=owner.update({...frame,beat});
      const wrist=palm.getWorldPosition(new T.Vector3()),q=palm.getWorldQuaternion(new T.Quaternion());
      if(previous){
        assert.ok(wrist.distanceTo(previous)<.06);
        assert.ok(rotation.angleTo(q)<.19);
      }
      previous=wrist;rotation=q;
      if(i>=75&&i<=98){
        assert.ok(hands[k].distanceTo(wrist)<1e-6);
        assert.ok(owner.ballHand.y>wrist.y+.06);
        for(const [j,length] of [.218,.244,.227,.18].entries()){
          const tip=bone('fseg-'+side+'-'+j+'-c').localToWorld(new T.Vector3(0,length*.25,0));
          const radius=tip.distanceTo(owner.ballHand);
          assert.ok(Math.abs(radius-BALL_RADIUS)<.008,JSON.stringify({k,i,j,radius}));
        }
      }
      if(i===99){
        release=wrist;
        assert.ok(wrist.y>1.36&&wrist.z>.26);
      }
      if(i===106)assert.ok(wrist.y>1.54&&wrist.z>release.z+.08);
    }
    assert.equal(owner.ballHand,null);
  }
});

test('A slow frame crossing release does not launch the ball from the follow-through',{skip:!threePath},async()=>{
  const T=await import(threePath),contact=throwContact(T),origin=new T.Vector3(-66,15,-766);
  const ball=new T.Vector3(),hand=new T.Vector3();
  for(const elapsed of [-.04,.06]){
    const beat=parkBeat(THROW_AT+elapsed);
    hand.copy(origin).add(new T.Vector3(.51,1.5+elapsed*1.8,.37+elapsed*1.2));
    ball.set(.25+2.685*beat.toss,.055+beat.lift,3.795*beat.toss).add(origin);
    const expected=ball.clone().addScaledVector(new T.Vector3(.26,.525,.37),1-elapsed/1.06);
    contact(ball,beat,hand,origin);
    assert.ok(ball.distanceTo(elapsed<0?hand:expected)<1e-6);
  }
});

test('Fetch gaze switches sides, follows the ball and leaves both wrists and ball grip unchanged',{skip:!threePath},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createWalkAvatar}=await import('../docs/walk3d/owner_avatar.js');
  const {THREE:T,avatar,bone}=await load(),scene=new T.Scene(),fallback=new T.Group();
  fallback.userData.pose=()=>{};
  const owner=createWalkAvatar({THREE:T,scene,fallback,
    createRig:()=>({root:avatar.root,load:async()=>{},update:avatar.update})});
  const frame={position:new T.Vector3(-66,15,-766),direction:new T.Vector3(.046,0,1).normalize(),
    visible:true,walking:false,dt:1/60,walkDistance:0,playback:2};
  const dogs=[new T.Group(),new T.Group()],ball=new T.Group();
  scene.add(...dogs,ball);
  owner.update(frame);await Promise.resolve();
  const head=bone('head'),wrist=[bone('palml'),bone('palmr')];
  const previous=new T.Quaternion(),q=new T.Quaternion(),dir=new T.Vector3();
  for(let i=0;i<1080;i++){
    const beat=i<960?parkBeat(i/60):null;
    owner.update({...frame,beat});
    const hands=wrist.map(w=>w.getWorldPosition(new T.Vector3()));
    const grip=owner.ballHand?.clone(),neutral=head.getWorldQuaternion(q).clone();
    if(beat){
      const sign=beat.round?-1:1;
      const pos=parkDog(frame.position,beat.round,beat);
      dogs[beat.round].position.set(pos.x,frame.position.y,pos.z);
      ball.visible=beat.t>1&&beat.t<4.3;
      if(beat.t<=1.65&&grip)ball.position.copy(grip);
      else ball.position.set(sign*(.25+2.685*beat.toss),.055+beat.lift,3.795*beat.toss).add(frame.position);
    }
    owner.watchFetch(beat,dogs,ball,frame.dt);
    head.getWorldQuaternion(q);
    if(i)assert.ok(previous.angleTo(q)<.17,'frame '+i+' angle '+previous.angleTo(q));
    previous.copy(q);
    for(const [k,w] of wrist.entries())assert.ok(w.getWorldPosition(new T.Vector3()).distanceTo(hands[k])<1e-7);
    if(grip)assert.ok(grip.distanceTo(owner.ballHand)<1e-8);
    dir.set(0,0,1).applyQuaternion(q);
    if(i%480===81&&beat)assert.ok(dir.x*(beat.round?-1:1)>.4&&dir.y<-.25,JSON.stringify(dir));
    if(i%480===130&&beat)assert.ok(dir.y>.06,JSON.stringify(dir));
    if(i%480===383&&beat)assert.ok(dir.y<-.28,JSON.stringify(dir));
    if(i===1079)assert.ok(q.angleTo(neutral)<.001);
  }
});

test('Both park throws slide the leash to the matching cuff and clear the ball',{skip:!threePath},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createWalkAvatar}=await import('../docs/walk3d/owner_avatar.js');
  const {leashCuffs}=await import('../docs/walk3d/leash_cuffs.js');
  const {matchLeashHands}=await import('../docs/avatar_leashes.js');
  const {THREE:T,avatar}=await load(),scene=new T.Scene(),fallback=new T.Group();
  fallback.userData.pose=()=>{};
  const owner=createWalkAvatar({THREE:T,scene,fallback,
    createRig:()=>({root:avatar.root,load:async()=>{},update:avatar.update})});
  const frame={position:new T.Vector3(),direction:new T.Vector3(.046,0,1).normalize(),
    visible:true,walking:false,dt:1/60,walkDistance:0,playback:2};
  const cuff=leashCuffs(T,scene),mesh=scene.getObjectByName('Leash wrist loops');
  assert.ok(mesh.geometry.index.count/3<1500);
  owner.update(frame);await Promise.resolve();
  let previous;
  const checks=[0,0];
  for(let i=0;i<=960;i++){
    const beat=parkBeat(i/60),hands=owner.update({...frame,beat});
    const tips=hands.map((_,k)=>{
      const p=parkDog(frame.position,k,beat);
      return new T.Vector3(p.x,.35,p.z);
    });
    const assignment=matchLeashHands(hands,tips),original=hands.map(p=>p.clone());
    cuff(owner.palms,hands,tips,owner.transfer,frame.direction);
    assert.deepEqual(matchLeashHands(hands,tips),assignment);
    // Sample opposite vertices on both rims of the rendered 20-sided
    // cylinder. A correct rope endpoint alone cannot detect an elbow band.
    const pos=mesh.geometry.attributes.position;
    for(const [dog,side] of assignment.entries()){
      const at=i=>new T.Vector3().fromBufferAttribute(pos,dog*pos.count/2+i);
      const inner=at(0).lerp(at(10),.5),outer=at(21).lerp(at(31),.5);
      const wrist=owner.palms[side].getWorldPosition(new T.Vector3());
      assert.ok(inner.distanceTo(wrist)<.015&&outer.distanceTo(wrist)<.031,'wrist '+i);
      assert.ok(inner.distanceTo(outer)<.021&&inner.distanceTo(at(0))>.037&&outer.distanceTo(at(21))<.040,'band size '+i);
    }
    for(const [side,h] of hands.entries()){
      if(previous)assert.ok(previous[side].distanceTo(h)<.06,'step '+i);
      if(owner.transfer?.side!==side)assert.ok(original[side].equals(h));
      else if(beat.t>1&&beat.t<=1.65){
        const tip=tips[assignment.indexOf(side)];
        const closest=new T.Line3(h,tip).closestPointToPoint(owner.ballHand,true,new T.Vector3());
        assert.ok(closest.distanceTo(owner.ballHand)>.055+.0074,'rope '+i);
        checks[side]++;
      }
    }
    previous=hands;
  }
  assert.ok(mesh.visible&&checks.every(count=>count>=38));
  cuff(null);
  assert.equal(mesh.visible,false);
});

test('Paw print repeats across the UV seam, shares one map and keeps the untextured fallback',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>.125,space);
  const frame={enabled:true,p,dt:1/60,dogs:[new T.Group(),new T.Group()],dark:false,rain:false};
  const ball=garden.ball,plain=ball.material;
  garden.update({...frame,beat:parkBeat(1.63),reduced:true});
  assert.equal(ball.material,plain);
  assert.equal(plain.map,null);
  garden.update({...frame,beat:parkBeat(1.63),reduced:false});
  const printed=ball.material,map=printed.map;
  assert.equal(map.wrapS,T.RepeatWrapping);
  assert.equal(map.generateMipmaps,true);
  assert.equal(map.colorSpace,T.SRGBColorSpace);
  const {width,height,data}=map.image;
  assert.equal(data.byteLength,128*1024);
  const rgb=(x,y)=>{const i=4*(x+y*width);return data[i]*65536+data[i+1]*256+data[i+2];};
  for(let y=0;y<height;y++)for(let x=0;x<width/4;x++){
    for(let k=1;k<4;k++)assert.equal(rgb(x,y),rgb(x+k*width/4,y));
  }
  assert.equal(rgb(114,60),0x174969);
  assert.equal(rgb(114,74),0xffefbf);
  assert.equal(rgb(84,64),0xff5621);
  garden.update({...frame,beat:parkBeat(3.73),reduced:true});
  assert.equal(ball.material,plain);
  garden.update({...frame,beat:parkBeat(9.63),reduced:false});
  assert.equal(ball.material,printed);
});

test('Leash snap pivots around each D-ring, follows tension and keeps the rope seated',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),update=leashClips(T,scene);
  const clips=scene.getObjectByName('Leash swivels'),m=new T.Matrix4();
  assert.ok(clips.geometry.attributes.position.count/3<500);
  const dogs=[new T.Group(),new T.Group()],up=new T.Vector3(0,1,0);
  const last=[up.clone(),up.clone()];
  for(let i=0;i<300;i++){
    const anchors=dogs.map((dog,k)=>{
      dog.rotation.y=i*.04+k*Math.PI;
      return new T.Vector3(k?-.8:.8,.34+.02*Math.sin(i*.09+k),0);
    });
    const tips=anchors.map(a=>a.clone().addScaledVector(up,SWIVEL_HEIGHT));
    const hands=anchors.map(a=>a.clone().add(new T.Vector3(0,.65,i<100?4:i<200?-4:0)));
    update.aim(hands,tips,1/60);
    update(dogs,dogs,tips);
    for(let k=0;k<2;k++){
      clips.getMatrixAt(k,m);
      assert.ok(new T.Vector3().setFromMatrixPosition(m).distanceTo(anchors[k])<1e-6);
      assert.ok(new T.Vector3(0,SWIVEL_HEIGHT,0).applyMatrix4(m).distanceTo(tips[k])<1e-6);
      const axis=up.clone().transformDirection(m);
      assert.ok(axis.y>.47&&last[k].angleTo(axis)<.35);
      if(i===99)assert.ok(axis.z>.85);
      if(i===199)assert.ok(axis.z<-.85);
      if(i===299)assert.ok(axis.y>.999);
      last[k].copy(axis);
    }
  }
});

test('Woven leads keep stitch pitch and clip phase while extending, sagging and changing tier',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),V=T.Vector3;
  const {createWorldLeashes}=await import('../docs/avatar_leashes.js');
  const {leashWeave}=await import('../docs/walk3d/leash_weave.js');
  const ropes=createWorldLeashes({THREE:T,scene,scale:.01}),meshes=ropes.meshes;
  const plain=meshes.map(m=>m.material),weave=leashWeave(T,meshes);
  const hands=[new V(.3,.95,0),new V(-.3,.95,0)],tips=[new V(.65,.38,.6),new V(-.65,.38,.6)];
  const maps=[];
  for(let i=0;i<=180;i++){
    for(const tip of tips)tip.z=.6+3.9*Math.sin(Math.PI*i/180);
    ropes.update({hands,tips,body:new V(),taut:tips.map(t=>t.z>1.2)});
    const previous=meshes.map(m=>m.geometry.attributes.position.version);
    weave(true);
    for(const [k,m] of meshes.entries()){
      const {uv,position}=m.geometry.attributes,{sides,ringCount}=m.geometry.userData;
      assert.equal(position.version,previous[k]);
      if(!i)maps.push(m.material.map);
      const map=maps[k];
      assert.equal(m.material.map,map);
      assert.equal(map.image.data.byteLength,16384);
      assert.ok(map.generateMipmaps&&map.minFilter===T.LinearMipmapLinearFilter);
      assert.equal(map.wrapT,T.RepeatWrapping);
      const center=n=>new V().fromBufferAttribute(position,n).lerp(new V().fromBufferAttribute(position,n+sides/2),.5);
      assert.equal(uv.getY((ringCount-1)*sides),0);
      for(let n=0;n<position.count;n+=sides){
        for(let s=0;s<sides;s++)assert.equal(uv.getX(n+s),s%2);
        if(n)assert.ok(Math.abs((uv.getY(n-sides)-uv.getY(n))*.052-center(n).distanceTo(center(n-sides)))<1e-6);
      }
    }
  }
  assert.notDeepEqual(maps[0].image.data,maps[1].image.data);
  weave(false);
  meshes.forEach((m,k)=>assert.equal(m.material,plain[k]));
});

test('Bilateral harness labels follow scaled v3 bodies without mirroring or appearing on missing dogs',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),dogs=[new T.Group(),new T.Group()];
  const {harnessNames}=await import('../docs/walk3d/harness_names.js');
  const update=harnessNames(T,scene,dogs,new T.Texture()),mesh=scene.getObjectByName('Harness names');
  update(true);assert.equal(mesh.visible,false);
  const {position,uv}=mesh.geometry.attributes;
  assert.equal(mesh.geometry.index.count/3,64);
  for(const [k,d] of dogs.entries()){
    d.userData.sculpt='assets/dogs/'+(k?'sara':'maji')+'-sculpt-v3.glb';
    d.scale.setScalar(.01);
    const holder=new T.Group();holder.name='sculpt-body';holder.scale.y=k?40/42:1;
    d.add(holder);
  }
  const local=i=>new T.Vector3().fromBufferAttribute(position,i);
  for(let f=0;f<120;f++){
    dogs.forEach((d,k)=>{
      d.position.set(-66+k,16,-766+f*.025);d.rotation.y=f*.04;
      d.children[0].rotation.z=.15*Math.sin(f*.2+k);
    });
    update(true);assert.ok(mesh.visible);
    for(const [k,d] of dogs.entries())for(const side of [-1,1]){
      const start=k*30+(side>0?15:0),h=d.children[0];
      const a=h.worldToLocal(local(start)),b=h.worldToLocal(local(start+4));
      assert.ok(Math.abs(a.x-.85)<.005&&Math.abs(b.x-10.85)<.005);
      assert.ok(a.z*side>9.8&&b.z*side>11);
      assert.equal(uv.getX(start+4)-uv.getX(start),side);
      assert.ok(uv.getY(start+10)>uv.getY(start));
      assert.ok(k?uv.getY(start+10)<.5:uv.getY(start)>.5);
    }
  }
  dogs[0].visible=false;update(true);
  assert.ok(mesh.visible&&local(0).length()===0&&local(30).length()>0);
  update(false);assert.equal(mesh.visible,false);
});

test('Night names and stitched tracers ease with park dusk and return to daylight without new meshes',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  const {harnessNames}=await import('../docs/walk3d/harness_names.js');
  const {createWorldLeashes}=await import('../docs/avatar_leashes.js');
  const {leashWeave}=await import('../docs/walk3d/leash_weave.js');
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const dogs=[new T.Group(),new T.Group()],garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>.125,space);
  const names=harnessNames(T,scene,dogs,new T.Texture()),labels=scene.getObjectByName('Harness names').material;
  const ropes=createWorldLeashes({THREE:T,scene,scale:.01}),weave=leashWeave(T,ropes.meshes);
  const count=scene.children.length;
  assert.equal(labels.emissiveMap,labels.map);
  for(let step=0;step<420;step++){
    const dark=step>=10&&step<210,last=garden.dusk;
    garden.update({enabled:true,p,dt:1/60,dogs,dark,rain:step>110,reduced:false});
    names(true,garden.dusk);weave(true,garden.dusk);
    const [a,b]=ropes.meshes.map(m=>m.material);
    assert.equal(a.emissiveMap,b.emissiveMap);
    assert.equal(a.emissiveMap.image.data.byteLength,16384);
    assert.ok(a.emissiveMap.image.data.includes(0)&&a.emissiveMap.image.data.includes(255));
    assert.ok(Math.abs(garden.dusk-last)<.034);
    assert.ok(dark?garden.dusk>=last:garden.dusk<=last);
    assert.equal(a.emissiveIntensity,b.emissiveIntensity);
    assert.equal(labels.emissiveIntensity,garden.dusk*.68);
    if(step===209)assert.ok(a.emissiveIntensity>.94&&labels.emissiveIntensity>.67);
    if(step===419||step===0)assert.ok(a.emissiveIntensity<.001&&labels.emissiveIntensity<.001);
  }
  assert.equal(scene.children.length,count);
});

test('Wet prints require a landing on stone, keep a fixed pool, dry and reset on seek',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene();
  const {rainTracks}=await import('../docs/walk3d/rain_tracks.js');
  const update=rainTracks(T,scene,new T.Texture()),mesh=scene.getObjectByName('Rain tracks');
  const floor=new T.Mesh(new T.PlaneGeometry(2,12).rotateX(-Math.PI/2),new T.MeshBasicMaterial());
  const {position,uv,color}=mesh.geometry.attributes;
  const step=(dt=1/60,rain=true,reset=false)=>update(floor,rain,dt,reset);
  const stamp=step(),foot={},pad={},p=new T.Vector3(0,.08,0);
  stamp(foot,p,0,1,0,true);
  assert.equal(position.version,0);
  stamp(foot,p,0,1,1,true);
  p.z+=.65;
  stamp(foot,p,0,1,.1,true);
  stamp(foot,p,0,1,0,true);
  assert.equal(position.version,1);
  assert.equal(uv.getX(0),.5);
  step(.1);assert.ok(mesh.visible);
  const peak=color.getW(0);step(.5);
  assert.ok(peak>.45&&color.getW(0)<peak);
  stamp(pad,p,0,1,.6,false);
  p.x=.98;stamp(pad,p,0,1,0,false);
  assert.equal(position.version,1,'reject partial paw on verge');
  for(let i=0;i<100;i++){
    stamp(pad,p,0,1,.7,false);p.x=i%2?.2:-.2;p.z=-5+i*.1;stamp(pad,p,0,1,0,false);
  }
  const rear={};stamp(rear,new T.Vector3(),0,1,.7,false);
  stamp(rear,p,0,1,0,false);
  assert.equal(position.version,101,'hind pad crossing a fresh print does not double-stamp');
  assert.equal(position.count,320);
  assert.equal(uv.getX(0),0);
  assert.equal(step(.1,false),null);
  step(1,false);assert.equal(mesh.visible,false);
  const again=step();again(foot,p,0,1,.8,true);p.z+=.8;again(foot,p,0,1,0,true);
  step(.2);assert.ok(mesh.visible);
  assert.equal(step(0,true,true),null);assert.equal(mesh.visible,false);
  assert.equal(update(null,true,1/60,false),null);
});

test('Lakeside wet stone follows rain and night without another draw or texture, then dries',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),p=new T.Vector3(lawn[0],0,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>0,()=>0,space,null,world.roads);
  const frame={enabled:true,p,dt:1/60,beat:null,dogs:[],dark:false,rain:false,reduced:false};
  const original=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
    garden.update(frame);await import('../docs/walk3d/park_paving.js');
    garden.update(frame);
    const paving=garden.paving,mat=paving.material,texture=mat.map,count=paving.parent.children.length;
    const shader={uniforms:{},fragmentShader:T.ShaderLib.lambert.fragmentShader};
    mat.onBeforeCompile(shader);
    assert.deepEqual(Object.keys(shader.uniforms),['stoneRain']);
    const state=shader.uniforms.stoneRain.value;
    assert.deepEqual(state.toArray(),[0,0,0]);
    for(let i=0;i<480;i++){
      const before=state.clone();
      garden.update({...frame,dark:i>=90,rain:i<240});
      assert.ok(Math.abs(before.y-state.y)<.034&&Math.abs(before.z-state.z)<.034);
      assert.ok(state.x>=before.x&&state.x-before.x<.017);
      if(i===239)assert.ok(state.y>.99&&state.z>.99);
    }
    assert.ok(state.y<.001&&state.z>.99);
    const end=state.x;
    garden.update(frame);assert.equal(state.x,end);
    assert.equal(paving.parent.children.length,count);
    assert.equal(mat.map,texture);
    const fallback={fragmentShader:'void main(){}',uniforms:{}};
    mat.onBeforeCompile(fallback);assert.deepEqual(fallback.uniforms,{});
  }finally{
    if(original===undefined)delete globalThis.document;
    else globalThis.document=original;
  }
});

test('Only contacts inside a filled paving pool throw beads and reset cancels the flight',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene();
  const {rainTracks}=await import('../docs/walk3d/rain_tracks.js');
  const {poolDepth}=await import('../docs/walk3d/park_paving.js');
  const update=rainTracks(T,scene,new T.Texture());
  const floor=new T.Mesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),new T.MeshBasicMaterial());
  const step=()=>update(floor,true,1/60,false);
  let wet,dry;
  for(let u=.1;u<.9;u+=.05)for(let v=.1;v<.9;v+=.05){
    const uv={x:u,y:v},depth=poolDepth(uv,1);
    assert.equal(poolDepth(uv,0),0);
    if(depth>.99)wet=new T.Vector3(2*u-1,.08,1-2*v);
    if(depth===0)dry=new T.Vector3(2*u-1,.08,1-2*v);
  }
  assert.ok(wet&&dry);
  floor.userData.poolAt=uv=>poolDepth(uv,1);
  function land(point,shoe){
    const stamp=step(),key={};
    stamp(key,new T.Vector3(2,0,2),0,1,1,shoe);
    stamp(key,point,0,1,0,shoe);
  }
  land(dry,false);
  assert.equal(scene.getObjectByName('Foot splashes'),undefined);
  land(wet,true);
  const splash=scene.getObjectByName('Foot splashes'),m=new T.Matrix4();
  let peak=0;
  for(let i=1;i<=25;i++){
    step();
    if(i===1)assert.equal(splash.count,16);
    for(let k=0;k<splash.count;k++){
      splash.getMatrixAt(k,m);
      const p=new T.Vector3().setFromMatrixPosition(m);
      assert.ok(p.y>0&&p.y<.13&&Math.hypot(p.x-wet.x,p.z-wet.z)<.36);
      peak=Math.max(peak,p.y);
    }
  }
  assert.ok(peak>.1&&!splash.visible);
  land(wet,false);step();assert.equal(splash.count,12);
  update(floor,true,0,true);assert.equal(splash.visible,false);
});

test('A dog can lead across the wet lakeside knot without falling back behind its owner',()=>{
  const space=createWalkSpace(world);
  const x=-66.3,z=-772.9;
  for(let i=0;i<=100;i++){
    const offset=i*.02-1;
    for(const side of [-1,1]){
      const dogX=x+side*.63,dogZ=z+offset+.97;
      assert.ok(space.safe(dogX,dogZ)&&space.limitToPath(dogX,dogZ,x,z+offset));
      assert.ok(space.clearLine(x,z+offset,dogX,dogZ));
    }
  }
  const isolated=createWalkSpace({buildings:[],water:[],roads:[
    {k:'footway',w:2,p:[[0,0],[0,2],[0,4],[0,6]]},
    {k:'footway',w:2,p:[[0,2],[3,2]]}
  ]});
  assert.equal(isolated.limitToPath(0,2.9,0,1.9),true);
  assert.equal(isolated.limitToPath(1.3,2,0,1.9),false);
  assert.equal(isolated.limitToPath(0,5.2,0,1.9),false);
  assert.equal(isolated.limitToPath(.92,2.9,0,1.9),false);
});

import {approachAngle} from '../docs/walk3d/outdoor.js';
test('WORLD3 dogs keep formation across intersecting paths and bridge approaches both ways',()=>{
  const route=measurePath(repairWalkPath(extended.p,world,space).points);
  const sample=d=>pathPoint(route,d),dt=1/60;
  for(const join of [705,1517,1689,1727])for(const sign of [1,-1]){
    let last=[],previous,yaw;
    for(let frame=0;frame<370;frame++){
      const d=join+sign*(frame*1.3*dt-4),p=sample(d),a=sample(d+sign*1.6);
      const target=Math.atan2(a.x-p.x,a.z-p.z);
      yaw=approachAngle(yaw??target,target,dt);
      const dir={x:Math.sin(yaw),z:Math.cos(yaw)},pair=[];
      for(let k=0;k<2;k++){
        const q=formation(p,dir,k,sign>0?d:2*route.length-d,signalStep(zones,d,d,6).heel,0,null);
        const old=last[k];
        if(old)for(const axis of ['x','z'])q[axis]+=(old[axis]+p[axis]-previous[axis]-q[axis])*Math.exp(-7*dt);
        const dog=guideWalkDog(q,p,dir,sample,d,sign,space,pair[0]);
        assert.ok(dog&&space.safe(dog.x,dog.z)&&space.clearLine(p.x,p.z,dog.x,dog.z),d+' unsafe');
        assert.ok(Math.hypot(dog.x-p.x,dog.z-p.z)>.38);
        if(k)assert.ok(Math.hypot(dog.x-pair[0].x,dog.z-pair[0].z)>.48);
        if(old)assert.ok(Math.hypot(dog.x-old.x,dog.z-old.z)<.15,d+' jump');
        pair.push(dog);
      }
      previous=p;last=pair;
    }
  }
});

import {homePivot,pivotDog,TURN_SECONDS} from '../docs/walk3d/park_game.js';
test('WORLD3 automatic return pivots on the meadow with both leads on their own side',()=>{
  const route=measurePath(extended.p),p=pathPoint(route,route.length),back=pathPoint(route,route.length-1.6);
  const bearing=Math.atan2(back.x-p.x,back.z-p.z),start=bearing+Math.PI;
  const from=[0,1].map(k=>{
    const q=parkDog({x:0,z:0},k,parkBeat(PLAY_SECONDS));
    return {x:q.x*Math.cos(start)-q.z*Math.sin(start),z:q.z*Math.cos(start)+q.x*Math.sin(start)};
  });
  let prev=[],angle=start,walk=0;
  for(let frame=0;frame<=TURN_SECONDS*60;frame++){
    const pivot=homePivot(start,bearing,frame/60),dir={x:Math.sin(pivot.yaw),z:Math.cos(pivot.yaw)};
    assert.ok(pivot.yaw>=angle&&pivot.yaw-angle<.045);
    assert.ok(pivot.walk>=walk&&pivot.walk-walk<.021);
    const pair=[];
    for(let k=0;k<2;k++){
      const q=pivotDog(p,from[k],dir,k,pivot.t);
      assert.ok(space.safe(q.x,q.z)&&space.clearLine(p.x,p.z,q.x,q.z));
      if(k)assert.ok(Math.hypot(q.x-pair[0].x,q.z-pair[0].z)>1.1);
      const x=q.x-p.x,z=q.z-p.z;
      assert.ok((x*dir.z-z*dir.x)*(k?-1:1)>.55&&x*dir.x+z*dir.z>.62);
      if(prev[k])assert.ok(Math.hypot(q.x-prev[k].x,q.z-prev[k].z)<.045);
      else assert.ok(Math.hypot(x-(k?-.68:.68),z-.67)<1e-8);
      pair.push(q);
    }
    prev=pair;angle=pivot.yaw;walk=pivot.walk;
  }
  assert.ok(Math.abs(Math.cos(angle-bearing)-1)<1e-10);
  assert.deepEqual(homePivot(start,bearing,10),homePivot(start,bearing,TURN_SECONDS));
});

import {pickupBeat,PICKUP_TIME} from '../docs/walk3d/fetch_throw.js';
test('WORLD3 the returned ball stays on the paving until the right hand closes and lifts it into throw two',{skip:!threePath},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createWalkAvatar}=await import('../docs/walk3d/owner_avatar.js');
  const {THREE:T,avatar,bone}=await load();
  const scene=new T.Scene(),p=new T.Vector3(lawn[0],15.57,lawn[1]);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  scene.background=new T.Color();scene.fog=new T.Fog(0,20,300);
  const garden=buildGarden(T,scene,{sample:()=>p},()=>p.y,()=>p.y,space,new T.Texture());
  const dogs=[42,40].map((h,i)=>makeDogRig(T,{id:'狗-'+(i+1),h}).root);
  const fallback=new T.Group();fallback.userData.pose=()=>{};
  const owner=createWalkAvatar({THREE:T,scene,fallback,
    createRig:()=>({root:avatar.root,load:async()=>{},update:avatar.update})});
  const frame={position:p,direction:new T.Vector3(.046,0,1).normalize(),
    visible:true,walking:false,dt:1/60,walkDistance:0,playback:1};
  owner.update(frame);await Promise.resolve();
  const {ball}=garden;
  let rest,spin,last,rotation,previous;
  for(let i=360;i<660;i++){
    const elapsed=i/60-7.3;
    if(elapsed>=0&&!rest){
      rest=ball.position.clone().sub(p);spin=ball.quaternion.clone();
    }
    const beat=pickupBeat(parkBeat(i/60-Math.min(PICKUP_TIME,Math.max(0,elapsed))),elapsed,rest,spin);
    owner.update({...frame,beat});
    dogs.forEach((dog,k)=>{
      dog.scale.setScalar(.01);
      const q=parkDog(p,k,beat);
      dog.position.set(q.x,p.y,q.z);dog.rotation.y=Math.atan2(-q.dz,q.dx);
      dog.userData.update(frame.dt,{state:'stand'});
    });
    garden.update({enabled:true,p,dt:frame.dt,dogs,dark:false,rain:false,reduced:false,beat,palm:owner.ballHand});
    if(elapsed<0)continue;
    const wrist=bone('palmr').getWorldPosition(new T.Vector3());
    const angle=bone('palmr').getWorldQuaternion(new T.Quaternion());
    assert.ok(ball.visible&&ball.scale.x===1&&ball.position.y>=p.y+BALL_RADIUS-1e-6);
    if(elapsed<=1){
      assert.ok(ball.position.distanceTo(rest.clone().add(p))<1e-6);
      assert.ok(ball.quaternion.angleTo(spin)<1e-6);
    }
    if(i===498){
      assert.ok(owner.ballHand.distanceTo(ball.position)<.035);
      assert.ok(bone('palml').getWorldPosition(new T.Vector3()).y-p.y>.56);
    }
    if(elapsed>2.3)assert.ok(bone('head').getWorldPosition(new T.Vector3()).y-p.y>1.45);
    if(elapsed>1.2)assert.ok(ball.position.distanceTo(owner.ballHand)<.01);
    if(last){
      assert.ok(wrist.distanceTo(last)<.06&&angle.angleTo(rotation)<.12,'wrist '+i);
      assert.ok(previous.distanceTo(ball.position)<.06,'ball '+i);
    }
    last=wrist;rotation=angle;previous=ball.position.clone();
  }
});

import {fetchArms,fetchEyes} from '../docs/walk3d/fetch_view.js';
// The sleeve past the elbow hangs on helper bones that share the hand's turn (avatar_outfit.js):
// they are the same forearm, so their weights are added to it.
function limbWeights(mesh,i){
  const {skinIndex,skinWeight}=mesh.geometry.attributes,sum={};
  for(let j=0;j<4;j++){
    const name=mesh.skeleton.bones[skinIndex.getComponent(i,j)].name.replace(/^(?:forearm-twist-([lr])-\d|sleeve-wrist-([lr]))$/,(_,s,t)=>'LowerArm'+(s||t).toUpperCase());
    sum[name]=(sum[name]||0)+skinWeight.getComponent(i,j);
  }
  return Object.entries(sum);
}
test('WORLD3 first-person fetch reuses the rig and restores the full body even on draw failure',{skip:!threePath},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load();
  const groups=[];
  avatar.root.traverse(node=>{if(node.isMesh)groups.push([node,node.geometry,node.visible]);});
  const draw=fetchArms(T,avatar.root);
  const check=()=>{
    let fingers=0,sleeve=0;
    for(const [mesh,original] of groups)if(mesh.visible){
      const {index,attributes}=mesh.geometry;
      assert.equal(attributes.position,original.attributes.position);
      assert.ok(index.count>0&&index.count<=original.index.count);
      for(const i of index.array){
        const name=mesh.skeleton.bones[attributes.skinIndex.getX(i)].name;
        assert.notEqual(name,'Head');
        if(name.startsWith('fseg'))fingers++;
        if(mesh.material.visible)for(const [bone,w] of limbWeights(mesh,i))
          if(bone.startsWith('LowerArm')&&w>.5)sleeve++;
      }
    }
    assert.ok(fingers>1000&&sleeve>100);
  };
  draw(true,check);
  assert.throws(()=>draw(true,()=>{check();throw Error('lost context');}),/lost context/);
  for(const [mesh,geometry,visible] of groups){
    assert.equal(mesh.geometry,geometry);
    assert.equal(mesh.visible,visible);
  }
});

test('WORLD3 owner view keeps the real wrist, release and first bounce in frame for both hands',{skip:!threePath},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createWalkAvatar}=await import('../docs/walk3d/owner_avatar.js');
  const {THREE:T,avatar}=await load();
  const camera=new T.PerspectiveCamera(56,4/3,.1,820),eyes=fetchEyes(T);
  const scene=new T.Scene(),p=new T.Vector3(lawn[0],15.57,lawn[1]);
  const fallback=new T.Group();fallback.userData.pose=()=>{};
  const owner=createWalkAvatar({THREE:T,scene,fallback,createRig:()=>({root:avatar.root,load:async()=>{},update:avatar.update})});
  const frame={position:p,direction:new T.Vector3(.046,0,1).normalize(),visible:true,walking:false,dt:1/60,walkDistance:0,playback:1};
  owner.update(frame);await Promise.resolve();
  const toss=throwContact(T),ball=new T.Object3D();
  for(const k of [0,1]){
    let prev;
    for(let i=0;i<=170;i++){
      const beat=parkBeat(8*k+i/60);
      owner.update({...frame,beat});
      ball.scale.setScalar(heldSize(beat,owner.ballHand));ball.visible=ball.scale.x>.001;
      ball.position.set(p.x+(k?-1:1)*(.25+2.685*beat.toss),p.y+BALL_RADIUS+beat.lift,p.z+3.795*beat.toss);
      if(ball.visible)toss(ball.position,beat,owner.ballHand,p);
      camera.position.set(p.x,p.y+1.63,p.z);camera.lookAt(p.x,p.y+1.35,p.z+5);
      eyes(camera,p,beat,ball,frame.dt,i===0);
      camera.updateMatrixWorld();
      if(prev)assert.ok(camera.quaternion.angleTo(prev)<.09,'angle '+i);
      prev=camera.quaternion.clone();
      if(i>=72){
        const q=ball.position.clone().project(camera);
        assert.ok(Math.abs(q.x)<1&&Math.abs(q.y)<1&&q.z<1&&q.z>-1,'ball '+i);
      }
    }
  }
});

test('WORLD3 a paused pickup stays steady and a manual return eases out of the low view',{skip:!threePath},async()=>{
  const T=await import(threePath),eye=fetchEyes(T),camera=new T.PerspectiveCamera();
  const p=new T.Vector3(),ball=new T.Object3D();
  ball.position.set(.35,.06,.23);
  const beat=pickupBeat(parkBeat(7.3),1.04,ball.position);
  const step=(pose,snap=false)=>{
    camera.position.set(0,1.63,0);camera.lookAt(0,1.35,5);
    eye(camera,p,pose,ball,1/60,snap);
  };
  step(parkBeat(0));
  assert.ok(camera.getWorldDirection(new T.Vector3()).z>.99);
  step(beat,true);
  const low=camera.position.clone(),angle=camera.quaternion.clone();
  step(beat);
  assert.ok(camera.position.distanceTo(low)<1e-8&&camera.quaternion.angleTo(angle)<1e-6);
  for(let i=0;i<36;i++){
    const last=camera.position.clone(),q=camera.quaternion.clone();
    step(null);
    assert.ok(last.distanceTo(camera.position)<.045&&q.angleTo(camera.quaternion)<.115);
  }
  assert.equal(camera.position.y,1.63);
  step(beat,true);step(null,true);
  assert.equal(camera.position.y,1.63);
});

for(const figure of ['B','real'])test(figure+' WORLD3 fetch hides shoulders and torso, fades both elbows and restores shared materials',{skip:!threePath},async()=>{
  const {loadFigure}=await import('../tools/figure_fixture.mjs');
  const {THREE:T,avatar}=await loadFigure(figure);
  const body=avatar.root.getObjectByName(figure==='real'?'real-forearms':'outfit-baked');
  const hands=avatar.root.getObjectByName('owner-hands');
  const outfit=avatar.root.getObjectByName('outfit-baked');
  const geometry=body.geometry,material=body.material,draw=fetchArms(T,avatar.root);
  const seen=new Set();
  draw(true,()=>{
    assert.notEqual(body.material,material);
    assert.equal(body.material.transparent,true);
    assert.ok(body.visible&&hands.visible);
    const drawn=new Set([body,hands]);
    if(outfit.visible)drawn.add(outfit);
    for(const part of drawn)for(const i of part.geometry.index.array){
      const {color}=part.geometry.attributes;
      let weight=0;
      for(const [name,w] of limbWeights(part,i)){
        if(/^(LowerArm|Palm|hand-thumb|Thumb|MiddleHand|Fingers|fseg-)/i.test(name))weight+=w;
        if(w>.5&&name.startsWith('LowerArm')&&color.getW(i)>0&&color.getW(i)<1)seen.add(name);
        if(w>.5&&name.startsWith('Palm'))assert.equal(color.getW(i),1);
      }
      if(color.getW(i)>0)assert.ok(weight>.45);
    }
  });
  assert.deepEqual(seen,new Set(['LowerArmL','LowerArmR']));
  assert.equal(body.material,material);
  assert.equal(body.geometry,geometry);
  if(figure==='B')assert.equal(geometry.attributes.color.itemSize,3);
  else assert.equal(geometry.attributes.color,undefined);
  assert.throws(()=>draw(true,()=>{throw Error('draw interrupted');}),/draw interrupted/);
  assert.equal(body.material,material);
  assert.equal(body.geometry,geometry);
});

import {scentView} from '../docs/walk3d/fetch_view.js';
test('WORLD3 first-person scent stops centre the correct dog and return to the street before departure',{skip:!threePath},async()=>{
  const T=await import(threePath),cam=new T.PerspectiveCamera(56,4/3,.1,820);
  const stops=scentAhead(path,[[10.77886,-28.82762],[56.71396,-24.07238]]);
  assert.deepEqual(stops.map(s=>s.dog),[0,1]);
  for(const stop of stops){
    const p=pathPoint(path,stop.at),glance=scentView(T),dir={x:p.dx,z:p.dz};
    const dog=new T.Object3D(),at=formation(p,dir,stop.dog,stop.at,0,0,stop);
    dog.position.set(at.x,0,at.z);
    cam.position.set(p.x,1.63,p.z);
    cam.lookAt(p.x+5*p.dx,1.35,p.z+5*p.dz);
    const forward=cam.quaternion.clone();
    let previous=forward;
    for(let i=0;i<=156;i++){
      cam.quaternion.copy(forward);
      glance(cam,true,dog,2.6-i/60,1/60,false);
      assert.ok(previous.angleTo(cam.quaternion)<.061);
      previous=cam.quaternion.clone();
      if(i===0||i===156)assert.ok(previous.angleTo(forward)<1e-6);
      if(i===78){
        cam.updateMatrixWorld();
        const q=dog.position.clone().add(new T.Vector3(0,.23,0)).project(cam);
        assert.ok(Math.hypot(q.x,q.y)<1e-6&&q.z<1&&q.z>-1);
      }
    }
    glance(cam,true,dog,1.3,1/60,false);
    for(let i=0;i<45;i++){
      const prior=cam.quaternion.clone();
      cam.quaternion.copy(forward);
      glance(cam,true,null,0,1/60,false);
      assert.ok(prior.angleTo(cam.quaternion)<.05);
    }
    assert.ok(cam.quaternion.angleTo(forward)<1e-6);
    glance(cam,false,dog,1.3,1/60,false);
    assert.ok(cam.quaternion.angleTo(forward)<1e-6);
  }
});

test('WORLD3 real nose vertices stay just outside the lamp base and tree during a sniff',{skip:!threePath},async()=>{
  const T=await import(threePath),v=new T.Vector3();
  for(const s of scentAhead(path,[[10.77886,-28.82762],[56.71396,-24.07238]])){
    const k=s.dog,p=pathPoint(path,s.at);
    const dog=makeDogRig(T,{id:'狗-'+(k+1),w:k?23:24,d:k?55:58,h:k?40:42}).root;
    const q=formation(p,{x:p.dx,z:p.dz},k,0,0,0,s);
    dog.scale.setScalar(.01);dog.position.set(q.x,0,q.z);dog.rotation.y=Math.atan2(-q.dz,q.dx);
    let mesh;
    dog.traverse(n=>{if(n.userData.mergedRanges?.['leather-nose'])mesh=n;});
    const [a,b]=mesh.userData.mergedRanges['leather-nose'];
    for(let frame=0;frame<110;frame++){
      dog.userData.update(1/60,{state:'sniff',...streetAttention(dog.position,s,true,false)});
      dog.updateMatrixWorld(true);
      let nearest=Infinity;
      for(let j=a;j<b;j++){
        v.fromBufferAttribute(mesh.geometry.attributes.position,j).applyMatrix4(mesh.matrixWorld);
        nearest=Math.min(nearest,Math.hypot(v.x-s.x,v.z-s.z));
      }
      const clearance=nearest-(k?.155:.145);
      assert.ok(clearance>.025&&clearance<.10);
    }
  }
});

import {crossingSignal,signalFrame} from '../docs/walk3d/crossing_signal.js';
test('WORLD3 red counter, walk animation and crossing hold share the route clock in both directions',()=>{
  const zone=zones[0];
  for(const sign of [-1,1]){
    const edge=sign>0?zone.at:zone.end;
    for(let i=0;i<5;i++){
      const red=signalStep(zones,edge,edge+sign*.2,12+i+.99);
      assert.ok(red.wait&&!red.green);
      assert.equal(red.distance,edge);
      assert.equal(red.seconds,5-i);
      assert.equal(signalFrame(red),4-i);
    }
    const frames=new Set();
    for(let i=0;i<12;i++){
      const green=signalStep(zones,edge,edge+sign*.2,17+(i+.5)/12);
      assert.ok(!green.wait&&green.green&&green.seconds===0);
      frames.add(signalFrame(green));
    }
    assert.equal(frames.size,12);
    const inside=signalStep(zones,edge+sign,edge+2*sign,24.1);
    assert.ok(inside.green&&signalFrame(inside)>=5);
  }
});

test('WORLD3 both signals face the opposite curb and share two batches even without canvas',{skip:!threePath},async()=>{
  const T=await import(threePath),route={sample:d=>pathPoint(path,d)};
  const light=crossingSignal(T,()=>21),zone=zones[0];
  light.update(signalStep(zones,zone.at,zone.at+.1,2),route);
  const [posts,faces]=light.root.children;
  assert.equal(light.root.children.length,2);
  assert.equal(faces.material.color.getHex(),0xff503c);
  for(const [i,d] of [zone.at,zone.end].entries()){
    const q=route.sample(d),m=new T.Matrix4(),post=new T.Matrix4();
    faces.getMatrixAt(i,m);posts.getMatrixAt(i,post);
    assert.deepEqual(m.elements,post.elements);
    const position=new T.Vector3().setFromMatrixPosition(m);
    const towards=new T.Vector3(q.x,position.y,q.z).sub(position).normalize();
    const normal=new T.Vector3(0,0,1).transformDirection(m);
    assert.ok(normal.dot(towards)>.95);
    assert.ok(projectPath(path,[position.x,position.z]).distance>1.4);
  }
  light.update(signalStep(zones,zone.end,zone.end-.1,6),route);
  assert.equal(faces.material.color.getHex(),0x35ff98);
  light.update(signalStep(zones,0,1,2),route);
  assert.equal(light.root.visible,false);
});

import {vehicleCycle,vehicleLenses} from '../docs/walk3d/vehicle_signal.js';

test('WORLD3 vehicle clearance gaps and overrun protection work in either direction',()=>{
  const z=zones[0];
  for(const sign of [1,-1]){
    const edge=sign>0?z.at:z.end,phase=vehicleCycle();
    const step=(t,d=edge)=>phase(t,signalStep(zones,d,d+.2*sign,t),true);
    for(const [time,key] of [[0,'red'],[.6,'green'],[2.9,'green'],[3,'amber'],[4.4,'red'],[5,'red'],[11.9,'red']])
      assert.equal(step(time),key);
    assert.equal(step(12.8,edge+sign),'red');
    assert.equal(step(13.5,edge+8*sign),'red');
    assert.equal(step(25),'green');
    assert.equal(phase(25,{},false),'red');
    assert.equal(step(36.9,edge+sign),'red');
    assert.equal(step(1),'green');
  }
});

test('WORLD3 LED lenses keep the pole intact and upload only when the light changes',{skip:!threePath},async()=>{
  const T=await import(threePath),parts=[new T.BoxGeometry()];
  const put=g=>parts.push(g.toNonIndexed());
  const set=vehicleLenses(T,put,parts);
  const n=parts.reduce((sum,g)=>sum+g.attributes.position.count,0);
  const colors=new T.Float32BufferAttribute(new Float32Array(n*3),3);
  const offset=parts[0].attributes.position.count,width=(n-offset)/3;
  for(const [i,phase] of ['green','amber','red'].entries()){
    set(colors,phase);
    set(colors,phase);
    assert.equal(colors.version,i+1);
    assert.equal(colors.getX(0),0);
    for(let j=0;j<3;j++){
      const k=offset+(j+1)*width-1;
      assert.equal(Math.max(colors.getX(k),colors.getY(k))>1,j===2-i);
    }
  }
});

import {curbPose} from '../docs/walk3d/outing.js';

test('WORLD3 dogs stagger their curb sits, skip short waits and stand before green',()=>{
  for(const k of [0,1]){
    assert.equal(curbPose(k,0,.8),undefined);
    assert.equal(curbPose(k,.95,3.95),undefined);
    assert.equal(curbPose(k,4,4.5),undefined);
    assert.equal(curbPose(k,2,2.6).weight,1);
    for(const hz of [24,60,120]){
      let last=0,starts=0,active=false;
      for(let i=0;i<5*hz;i++){
        const t=i/hz,r=curbPose(k,t,t+.55);
        if(r&&!active)starts++;
        active=!!r;
        assert.ok(Math.abs((r?.weight??0)-last)<3.1/hz);
        last=r?.weight??0;
      }
      assert.equal(starts,1);
    }
  }
  assert.ok(curbPose(0,.6,1.1));
  assert.equal(curbPose(1,.6,1.1),undefined);
});

test('WORLD3 both dog rigs smoothly sit and lift the leash clip without a jump at green',{skip:!threePath},async()=>{
  const T=await import(threePath);
  const items=[{id:'狗-1',name:'瑪吉',w:24,d:58,h:42},{id:'狗-2',name:'莎拉',w:23,d:55,h:40}];
  for(const [k,item] of items.entries()){
    const dog=makeDogRig(T,item).root,body=dog.getObjectByName('body');
    dog.scale.setScalar(.01);
    let prev,peak=0,delta=0;
    for(let frame=0;frame<=300;frame++){
      const t=frame/60,reply=curbPose(k,t-.55,t);
      dog.userData.update(1/60,{state:reply?'sit':'idle',reply,standImmediate:frame===0});
      dog.updateMatrixWorld(true);
      const clip=worldDogTip(T,dog,item);
      if(prev)delta=Math.max(delta,prev.distanceTo(clip));
      prev=clip.clone();
      peak=Math.max(peak,body.rotation.z);
    }
    assert.ok(peak>.78&&Math.abs(body.rotation.z)<.055);
    assert.ok(delta<.035,`${item.name} clip step ${delta}`);
  }
});

import {pawSlope} from '../docs/walk3d/paw_slope.js';

test('WORLD3 all four paw supports follow uphill, downhill and crossfall without changing dog heading',{skip:!threePath},async()=>{
  const T=await import(threePath);
  for(const [gx,gz] of [[.056,.43],[.02,.815],[-.4,.08]]){
    const pavement=(x,z)=>23+gx*x+gz*z;
    for(const yaw of [0,.54,1.605,-1.595,Math.PI]){
      const dog=new T.Group();
      dog.position.y=23.009;dog.rotation.y=yaw;
      pawSlope(dog,pavement,1,1/60,true);
      assert.equal(dog.rotation.y,yaw);
      for(const x of [-.16,.105])for(const z of [-.05,.05]){
        const v=dog.localToWorld(new T.Vector3(x,0,z));
        assert.ok(Math.abs(v.y-pavement(v.x,v.z)-.009)<1e-6);
      }
    }
  }
});

test('WORLD3 curb support rejects deck edges and eases back to flat walking',{skip:!threePath},async()=>{
  const T=await import(threePath),dog=new T.Group();
  const edge=(x,z)=>x>0?-Infinity:z<0?7:.42*z;
  pawSlope(dog,edge,1,1/60,true);
  assert.ok(Math.abs(dog.userData.pawPlane.z-.42)<1e-6);
  for(let i=0;i<60;i++){
    const q=dog.quaternion.clone();
    pawSlope(dog,edge,0,1/60,false);
    assert.ok(q.angleTo(dog.quaternion)<.09);
  }
  assert.ok(dog.quaternion.angleTo(new T.Quaternion())<1e-6);
});

test('WORLD3 both standing rigs keep pad soles within a centimetre of the sloped curb',{skip:!threePath},async()=>{
  const T=await import(threePath);
  const pavement=(x,z)=>23+.056*x+.43*z;
  for(const item of [{id:'狗-1',name:'瑪吉',w:24,d:58,h:42},{id:'狗-2',name:'莎拉',w:23,d:55,h:40}]){
    const dog=makeDogRig(T,item).root;
    dog.scale.setScalar(.01);
    dog.position.y=23.009;
    dog.rotation.y=1.605;
    dog.userData.update(1/60,{state:'stand',standImmediate:true});
    pawSlope(dog,pavement,1,1/60,true);
    dog.position.y-=dog.userData.pawPlane.drop;
    const gaps=[],v=new T.Vector3();
    dog.traverse(node=>{
      for(const [name,[first,end]] of Object.entries(node.userData.mergedRanges||{})){
        if(!name.endsWith('-dark-paw-pad'))continue;
        let gap=Infinity;
        for(let i=first;i<end;i++){
          node.localToWorld(v.fromBufferAttribute(node.geometry.attributes.position,i));
          gap=Math.min(gap,v.y-pavement(v.x,v.z));
        }
        gaps.push(gap);
      }
    });
    assert.equal(gaps.length,4);
    assert.ok(gaps.every(g=>Math.abs(g)<.01),gaps.join(','));
  }
});

import {shoeSlope} from '../docs/walk3d/shoe_slope.js';

test('WORLD3 slope aligns soles and cuffs without accumulating a shift in the shared walk',{skip:!threePath},async()=>{
  const T=await import(threePath),root=new T.Group(),model=new T.Group();
  root.add(model);model.scale.setScalar(.01);model.rotation.y=.48;
  root.position.set(277,23,-492);
  const feet=[],shins=[];
  for(const x of [-10,10]){
    const shin=new T.Bone(),foot=new T.Bone();
    model.add(shin,foot);
    shin.position.set(x,44,0);foot.position.set(x,4.72,-4);
    shins.push(shin);feet.push(foot);
  }
  root.updateMatrixWorld(true);
  const cuff=feet.map((f,i)=>shins[i].worldToLocal(f.getWorldPosition(new T.Vector3())));
  const slope=shoeSlope(T,feet,shins);
  const pavement=(x,z)=>22.991+.055*(x-277)+.43*(z+492);
  for(let i=0;i<90;i++){
    root.updateMatrixWorld(true);
    slope.update(root,pavement,1,1/60,i===0);
    for(const [k,foot] of feet.entries()){
      for(const z of [-14,3]){
        const v=foot.localToWorld(new T.Vector3(0,-4.72,z));
        assert.ok(Math.abs(v.y-pavement(v.x,v.z))<1e-6);
      }
      const end=shins[k].localToWorld(cuff[k].clone());
      assert.ok(end.distanceTo(foot.getWorldPosition(new T.Vector3()))<1e-6);
    }
    slope.restore();
    for(const foot of feet){
      assert.equal(foot.position.y,4.72);
      assert.equal(foot.quaternion.w,1);
      assert.equal(foot.userData.shoePlane,undefined);
    }
  }
});

test('WORLD3 shoes preserve swing clearance and ignore missing pavement after seek',{skip:!threePath},async()=>{
  const T=await import(threePath),root=new T.Group(),foot=new T.Bone();
  root.add(foot);foot.position.y=.1022;root.updateMatrixWorld(true);
  const slope=shoeSlope(T,[foot]);
  slope.update(root,(x,z)=>.4*z,1,1/60,true);
  const v=foot.localToWorld(new T.Vector3(0,-.0472,0));
  assert.ok(Math.abs(v.y-.4*v.z-.055)<1e-6);
  slope.restore();root.updateMatrixWorld(true);
  slope.update(root,()=>-Infinity,1,1/60,true);
  assert.equal(foot.position.y,.1022);
  assert.equal(foot.userData.shoePlane,undefined);
});

test('WORLD3 planted shoe keeps contact as the owner descends past it',{skip:!threePath},async()=>{
  const T=await import(threePath),root=new T.Group(),foot=new T.Bone();
  root.add(foot);
  const slope=shoeSlope(T,[foot]),pavement=(x,z)=>.43*z;
  for(let frame=0;frame<11;frame++){
    slope.restore();
    root.position.y=.009-.43*frame*1.3/60;
    foot.position.y=.0472;
    root.updateMatrixWorld(true);
    slope.update(root,pavement,1,1/60,frame===0);
    const toe=foot.localToWorld(new T.Vector3(0,-.0472,-.16));
    assert.ok(Math.abs(toe.y-pavement(toe.x,toe.z))<.004);
  }
});

import {curbLook} from '../docs/walk3d/fetch_focus.js';

test('WORLD3 curb attention follows actual sits and clears before green',()=>{
  assert.equal(curbLook(1,.8,3),null);
  assert.equal(curbLook(2,.5,0),null);
  assert.equal(curbLook(2,undefined,1),null);
  assert.equal(curbLook(1.7,.5,3).mix,0);
  assert.equal(curbLook(3,.5,3).mix,1);
  assert.equal(curbLook(3,.5,1).mix,0);
  assert.equal(curbLook(1.7,.5,2).mix,1);
  assert.equal(curbLook(4.2,.5,3),null);
});

test('WORLD3 owner checks both seated dogs smoothly and faces forward before walking',{skip:!threePath},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createWalkAvatar}=await import('../docs/walk3d/owner_avatar.js');
  const {THREE:T,avatar,bone}=await load(),scene=new T.Scene(),fallback=new T.Group();
  fallback.userData.pose=()=>{};
  const owner=createWalkAvatar({THREE:T,scene,fallback,
    createRig:()=>({root:avatar.root,load:async()=>{},update:avatar.update})});
  const frame={position:new T.Vector3(277,23,-492),direction:new T.Vector3(0,0,-1),
    visible:true,walking:false,dt:1/60,walkDistance:69200,playback:1};
  const dogs=[new T.Group(),new T.Group()];
  dogs.forEach((dog,k)=>dog.position.copy(frame.position).add(new T.Vector3(k?.58:-.58,0,-.04)));
  owner.update(frame);await Promise.resolve();
  const head=bone('head'),last=new T.Quaternion(),q=new T.Quaternion(),dir=new T.Vector3();
  // Let the shared avatar settle into the route heading before the red light.
  for(let i=0;i<90;i++)owner.update(frame);
  for(let i=0;i<=300;i++){
    const t=i/60;
    owner.update(frame);
    const wrists=owner.palms.map(w=>w.getWorldPosition(new T.Vector3()));
    const neutral=head.getWorldQuaternion(q).clone();
    const mask=dogs.reduce((n,_,k)=>curbPose(k,t-.5,t)?n|(1<<k):n,0);
    owner.watchFetch(null,dogs,null,frame.dt,curbLook(t,.5,mask));
    head.getWorldQuaternion(q);
    if(i)assert.ok(last.angleTo(q)<.09,'frame '+i+' angle '+last.angleTo(q));
    last.copy(q);
    for(const [k,w] of owner.palms.entries())assert.ok(w.getWorldPosition(new T.Vector3()).distanceTo(wrists[k])<1e-7);
    dir.set(0,0,1).applyQuaternion(q);
    if(i===101||i===188)assert.ok(dir.x*(i===101?-1:1)>.25&&dir.y<-.22,JSON.stringify(dir));
    if(i===287)assert.ok(q.angleTo(neutral)<.012);
  }
});

import {curbView} from '../docs/walk3d/fetch_view.js';

test('WORLD3 first-person curb glance keeps the horizon and returns to the signal both ways',{skip:!threePath},async()=>{
  const T=await import(threePath);
  for(const sign of [-1,1])for(const hz of [24,60,120]){
    const view=curbView(T),cam=new T.PerspectiveCamera(55,4/3,.03,780);
    const dir=new T.Vector3(0,0,sign),eye=new T.Vector3(0,1.63,0);
    cam.position.copy(eye);cam.lookAt(0,eye.y+sign*3.6,sign*5);
    const base=cam.quaternion.clone(),prev=base.clone(),right=new T.Vector3(),lastEye=eye.clone();
    for(let i=0;i<=5*hz;i++){
      const t=i/hz,mask=(curbPose(0,t-.5,t)?1:0)|(curbPose(1,t-.5,t)?2:0);
      cam.position.copy(eye);cam.quaternion.copy(base);
      view(cam,true,dir,curbLook(t,.5,mask),1/hz,false);
      assert.ok(cam.position.distanceTo(lastEye)<=.861/hz);
      assert.ok(cam.position.distanceTo(eye)<=.421);
      if(t>=4.8)assert.ok(cam.position.equals(eye));
      lastEye.copy(cam.position);
      assert.ok(prev.angleTo(cam.quaternion)<2.56/hz);
      prev.copy(cam.quaternion);
      right.set(1,0,0).applyQuaternion(prev);
      assert.ok(right.x*sign<-.95);
      if(i===Math.round(1.93*hz)||i===3*hz){
        cam.updateMatrixWorld();
        const a=new T.Vector3(sign*.58,.32,0).project(cam);
        const b=new T.Vector3(-sign*.58,.32,0).project(cam);
        assert.ok([a,b].every(v=>Math.max(Math.abs(v.x),Math.abs(v.y))<.98));
        assert.equal(Math.abs(a.x)<Math.abs(b.x),t<2);
      }
      if(t>=4.8)assert.ok(base.angleTo(prev)<1e-5);
    }
  }
});

test('WORLD3 interrupting the curb glance eases back, while a camera cut releases it immediately',{skip:!threePath},async()=>{
  const T=await import(threePath),cam=new T.PerspectiveCamera(),view=curbView(T);
  const dir=new T.Vector3(0,0,-1),base=cam.quaternion.clone();
  for(let i=0;i<60;i++){
    cam.position.set(0,0,0);cam.quaternion.copy(base);
    view(cam,true,dir,{mix:0,weight:1},1/60,false);
  }
  const last=cam.quaternion.clone();
  cam.quaternion.copy(base);
  view(cam,true,dir,null,1/60,false);
  assert.ok(last.angleTo(cam.quaternion)<.044);
  assert.ok(cam.quaternion.angleTo(base)>1);
  cam.quaternion.copy(base);
  view(cam,false,dir,null,1/60,false);
  view(cam,true,dir,null,1/60,false);
  assert.ok(cam.quaternion.equals(base));
});

for(const figure of ['B','real'])test(figure+' WORLD3 curb view keeps solid forearms and hands without shoes or torso',{skip:!threePath},async()=>{
  const {loadFigure}=await import('../tools/figure_fixture.mjs');
  const {THREE:T,avatar}=await loadFigure(figure);
  const mesh=avatar.root.getObjectByName(figure==='real'?'real-forearms':'outfit-baked');
  const hands=avatar.root.getObjectByName('owner-hands');
  const outfit=avatar.root.getObjectByName('outfit-baked');
  const {geometry,material}=mesh,draw=fetchArms(T,avatar.root);
  draw(true,()=>{
    assert.equal(mesh.material,material);
    assert.equal(mesh.material.transparent,false);
    if(figure==='B')assert.equal(mesh.geometry.attributes.color.itemSize,3);
    else assert.equal(mesh.geometry.attributes.color,undefined);
    const bones=new Set();
    assert.ok(mesh.visible&&hands.visible);
    const drawn=new Set([mesh,hands]);
    if(outfit.visible)drawn.add(outfit);
    for(const part of drawn)for(const i of part.geometry.index.array){
      for(const [name,w] of limbWeights(part,i)){
        if(w<.5)continue;
        assert.doesNotMatch(name,/foot|leg|torso|abdomen|head/i);
        bones.add(name);
      }
    }
    for(const name of ['LowerArmL','LowerArmR','PalmL','PalmR'])assert.ok(bones.has(name),name);
  },true);
  assert.equal(mesh.geometry,geometry);
  draw(true,()=>assert.equal(mesh.material.transparent,true));
});

test('WORLD3 first-person curb suppresses the two shoe shadows even with visible wrists',{skip:!threePath},async()=>{
  const T=await import(threePath),scene=new T.Scene(),direction=new T.Vector3(0,0,-1);
  const owner={root:new T.Group(),feet:[new T.Bone(),new T.Bone()]};
  const draw=footShadows(T,scene,new T.Texture(),[]);
  const mesh=scene.getObjectByName('Sole and paw contact');
  draw(true,owner,direction,null,true);
  assert.equal(owner.root.visible,true);
  assert.equal(mesh.geometry.drawRange.count,0);
  assert.equal(mesh.visible,false);
  draw(true,owner,direction);
  assert.equal(mesh.geometry.drawRange.count,12);
});

import {curbReply} from '../docs/walk3d/curb_reply.js';

test('WORLD3 seated dogs look up on either curb without moving their harnesses',{skip:!threePath},async()=>{
  const T=await import(threePath),p=new T.Vector3(277,23,-492);
  const items=[{id:'狗-1',name:'瑪吉',w:24,d:58,h:42},{id:'狗-2',name:'莎拉',w:23,d:55,h:40}];
  for(const sign of [-1,1])for(const [k,item] of items.entries()){
    const dog=makeDogRig(T,item).root,reply=curbReply(T,dog),head=dog.getObjectByName('head');
    const dir=new T.Vector3(0,0,sign),eye=p.clone().addScaledVector(dir,.42);eye.y+=1.63;
    const pavement=(x,z)=>p.y+(z-p.z)*(sign<0?.43:.81);
    dog.scale.setScalar(.01);
    const prev=new T.Quaternion(),q=new T.Quaternion();
    for(let i=0;i<=300;i++){
      const t=i/60,sit=curbPose(k,t-.5,t);
      dog.position.copy(p);dog.position.x+=sign*(k?-.58:.58);
      dog.rotation.set(0,-sign*Math.PI/2,0);
      dog.userData.update(1/60,{state:sit?'sit':'idle',reply:sit,standImmediate:i===0,
        ...streetAttention(dog.position,p,false,false)});
      pawSlope(dog,pavement,1,1/60,true);
      dog.updateMatrixWorld(true);
      const anchor=worldDogTip(T,dog,item).clone(),neutral=head.quaternion.clone();
      reply(p,dir,sit?.weight,1/60,i===0);
      dog.updateMatrixWorld(true);
      assert.ok(worldDogTip(T,dog,item).distanceTo(anchor)<1e-7);
      if(i===188){
        const ray=new T.Vector3(1,0,0).transformDirection(head.matrixWorld);
        assert.ok(ray.angleTo(eye.clone().sub(head.getWorldPosition(new T.Vector3())))<.22);
      }
      head.getWorldQuaternion(q);
      if(i>45)assert.ok(prev.angleTo(q)<.16,'frame '+i+' angle '+prev.angleTo(q));
      prev.copy(q);
      if(i===300)assert.ok(head.quaternion.angleTo(neutral)<.001);
    }
  }
});

import {curbExpression} from '../docs/walk3d/curb_reply.js';

test('WORLD3 curb tilts answer in sequence and breaths stay distinct at different frame rates',()=>{
  for(const hz of [24,60,120]){
    const peaks=[0,0],last=[0,0],largest=[0,0];
    for(let i=0;i<=5*hz;i++){
      const t=i/hz;
      for(const k of [0,1]){
        const pose=curbPose(k,t,t+.45);
        const {tilt,jaw}=curbExpression(k,t,pose?.weight||0);
        assert.ok(jaw>=0&&jaw<=.346);
        assert.ok(Math.abs(tilt-last[k])<1.1/hz);
        last[k]=tilt;
        if(Math.abs(tilt)>largest[k]){largest[k]=Math.abs(tilt);peaks[k]=t;}
      }
    }
    assert.ok(largest.every(a=>a>.46));
    assert.ok(peaks[1]-peaks[0]>1.1);
  }
});

test('WORLD3 curb jaw and tilt release to the original rig before fetch',{skip:!threePath},async()=>{
  const T=await import(threePath),p=new T.Vector3(),dir=new T.Vector3(0,0,-1);
  for(const [k,h] of [42,40].entries()){
    const dog=makeDogRig(T,{id:'狗-'+(k+1),h,w:k?23:24,d:k?55:58}).root;
    dog.scale.setScalar(.01);dog.position.x=k?.58:-.58;
    const head=dog.getObjectByName('head'),reply=curbReply(T,dog);
    const mesh=head.children.find(o=>o.userData.mergedRanges?.['lower-jaw']);
    const [a,b]=mesh.userData.mergedRanges['visible-pink-tongue'];
    const tongue=()=>mesh.geometry.attributes.position.array.slice(3*a,3*b);
    const rest=tongue(),last=new T.Quaternion(),q=new T.Quaternion();
    for(let i=0;i<=300;i++){
      const t=i/60,sit=curbPose(k,t-.5,t);
      dog.userData.update(1/60,{state:sit?'sit':'idle',reply:sit,standImmediate:i===0});
      const neutral=head.quaternion.clone();
      reply(p,dir,sit?.weight,1/60,false,sit&&curbExpression(k,t-.5,sit.weight));
      head.getWorldQuaternion(q);
      if(i>60)assert.ok(last.angleTo(q)<.16);
      last.copy(q);
      if(i===180)assert.notDeepEqual(tongue(),rest);
      if(i===300){
        assert.deepEqual(tongue(),rest);
        assert.ok(neutral.angleTo(head.quaternion)<.001);
      }
    }
  }
});

test('sculpt attachments accept current and future versions and reject unrelated assets',{skip:!threePath},async()=>{
  const T=await import(threePath);
  const {harnessNames}=await import('../docs/walk3d/harness_names.js');
  const scene=new T.Scene(),dogs=[new T.Group(),new T.Group()];
  for(const [i,d] of dogs.entries()){
    d.userData.sculpt='assets/dogs/'+(i?'sara':'maji')+'-sculpt-v5.glb';
    const body=new T.Group();body.name='sculpt-body';body.position.x=10;d.add(body);
    const tip=new T.Vector3();
    attachSwivel(d,tip);
    assert.equal(tip.x,14.6);
    d.userData.sculpt='assets/dogs/unrelated-sculpt-v5.glb';
    const fallback=new T.Vector3(1,2,3);attachSwivel(d,fallback);
    assert.equal(fallback.x,1);
    d.userData.sculpt='assets/dogs/'+(i?'sara':'maji')+'-sculpt-v12.glb';
  }
  const update=harnessNames(T,scene,dogs,new T.Texture());
  update(true);
  assert.ok(scene.getObjectByName('Harness names').visible);
});
