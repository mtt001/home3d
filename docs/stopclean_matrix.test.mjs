import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {load} from '../tools/motion_fixture.mjs';
import {createLife,station,storyAt,storyDay} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {DAILY,lasts} from './life_daily.js';
import {findPath} from './fpv_path.js';
import {consumeRoute,steerRoute,turnTo} from './fpv_route.js';
import {travelSpeed} from './life_transition.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)||!process.env.STOPCLEAN_MATRIX;
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const items=applyKitchenPhoto(model.furniture),nav=createNav(model,()=>items);
const ids=[...new Set([...storyDay.map(r=>r[1]),...Object.keys(DAILY)])].filter(id=>id!=='water');
const stations=new Map(),routes=new Map();
async function freshRig(){
 const {THREE:T}=await load(),{createAvatar}=await import('./avatar_rig.js');
 const oldWindow=globalThis.window,fetchOriginal=globalThis.fetch;
 globalThis.window=undefined;
 globalThis.fetch=async request=>{
  const url=new URL(typeof request==='string'?request:request.url??request);
  if(url.protocol!=='file:')throw Error('Only local fixtures are allowed');
  return new Response(readFileSync(fileURLToPath(url)),{status:200});
 };
 const avatar=createAvatar({THREE:T,scene:new T.Scene(),onError:e=>{throw e;}});
 try{await avatar.load();}finally{globalThis.fetch=fetchOriginal;globalThis.window=oldWindow;}
 const bone=name=>{let found;avatar.root.traverse(n=>{if(n.isBone&&n.name.toLowerCase()===name)found=n;});return found;};
 return {avatar,THREE:T,bone};
}
function initial(id){
 if(!stations.has(id))stations.set(id,station(id,items,nav,nav.spawn()));
 return stations.get(id);
}
function visible(o){
 for(let p=o;p;p=p.parent)if(!p.visible)return false;
 return (!o.material?.transparent||o.material.opacity>.01)&&o.matrixWorld.elements.slice(0,12).some(v=>Math.abs(v)>.00001);
}
function routeTo(from,id){
 const key=from+':'+id;
 if(!routes.has(key))routes.set(key,station(id,items,nav,initial(from).end));
 const a=routes.get(key);
 return a&&{...a,path:a.path.slice()};
}
async function measure(id,fraction,next,fps){
 const a=initial(id);if(!a)return {id,fraction,next,fps,blocked:'no station'};
 const {avatar,THREE:T,bone}=await freshRig(),root=avatar.root,dt=1/fps;
 globalThis.window={addEventListener(){}};
 globalThis.document={createElement:()=>({style:{}})};
 let point={...a.end},yaw=a.yaw,bodyYaw=a.yaw,route=[],speed=0,travel=0,first=true;
 const life=createLife({select:storyAt,host:{append(){},dataset:{}},stop(){},begin:kind=>{
  const b=first?{...a,path:[]}:routeTo(id,kind);
  first=false;if(b)route=b.path;return b;
 }});
 const bones=['palmr','palml','lowerarmr','lowerarml','head'].map(bone);
 const prior=bones.map(()=>null),peak=[0,0,0,0,0],propPrior=new Map();
 let propPeak=0,walking=false,oldGroups=[];
 const opts={visible:true,dt};
 function draw(){
  Object.assign(opts,{x:point.x,z:point.y,yaw:bodyYaw,walking,walkDistance:travel,y:life.sitting?(life.sitting.seat?.seatOffset??0)+40:0,
   seated:!!life.sitting,seatOffset:life.sitting?.seat?.seatOffset??0,life:life.pose});
  avatar.update(opts);root.updateMatrixWorld(true);
 }
 function advance(){
  life.tick(dt,true,!!route.length);
  walking=false;
  if(route.length&&!life.holding&&!life.rising){
   const maxSpeed=life.active?travelSpeed(speed,point,route,dt):150;
   const plan=steerRoute(point,route,{yaw,facing:bodyYaw,speed,maxSpeed,dt,nav,preservePath:life.active,brakeAtEnd:!life.active});
   yaw=plan.yaw;bodyYaw=plan.bodyYaw;speed=plan.speed;
   const old=point;point=consumeRoute(point,route,plan.distance);
   const moved=Math.hypot(point.x-old.x,point.y-old.y);travel+=moved;walking=moved>.001;
  }else if(life.facing!=null){
   const turn=turnTo(yaw,bodyYaw,life.facing,dt);yaw=turn.yaw;bodyYaw=turn.bodyYaw;
  }
  draw();
 }
 const asked=life.ask(id);
 if(!asked)return {id,fraction,next,fps,blocked:'request refused'};
 const target=(a.lasts??lasts(id))*fraction;
 life.tick(1,true,false);
 if(target>1.5)life.tick(target-1.5,true,false);
 for(let f=0;f<Math.ceil(.5*fps);f++)advance();
 // Track the outgoing scene, including unnamed meshes inside its groups.
 oldGroups=root.children.filter(g=>g.visible&&g.children.some(c=>c.name==='life-L'||c.name==='life-R'));
 const meshes=[];for(const g of oldGroups)g.traverse(o=>{if(o.isMesh)meshes.push(o);});
 for(let i=0;i<bones.length;i++)prior[i]=bones[i]?.getWorldPosition(new T.Vector3());
 for(const m of meshes)if(visible(m))propPrior.set(m,m.getWorldPosition(new T.Vector3()));
 let accepted=true;
 if(next==='tap'){
  life.cancel();route=[];
  for(const [dx,dy] of [[90,0],[-90,0],[0,90],[0,-90]]){
   const goal={x:point.x+dx,y:point.y+dy};
   if(!nav.free(goal.x,goal.y))continue;
   const path=findPath(nav,point,goal);
   if(path.length){route=path;break;}
  }
 }else accepted=life.ask(next);
 for(let f=0;f<2*fps;f++){
  advance();
  if(process.env.STOPCLEAN_TRACE&&f%Math.round(fps/10)===0)console.log('TRACE',f/fps,life.pose?.id,life.pose?.weight,life.sitting?.id,life.holding,route.length,meshes.filter(visible).length);
  for(let i=0;i<bones.length;i++){
   const p=bones[i]?.getWorldPosition(new T.Vector3());
   if(p&&prior[i]){
    const d=p.distanceTo(prior[i]);
    if(process.env.STOPCLEAN_TRACE&&d>4)console.log('STEP',f/fps,i,d.toFixed(2),life.pose?.id,life.pose?.weight,life.sitting?.id,walking);
    peak[i]=Math.max(peak[i],d);
   }
   prior[i]=p;
  }
  for(const m of meshes){
   if(!visible(m)){propPrior.delete(m);continue;}
   const p=m.getWorldPosition(new T.Vector3()),old=propPrior.get(m);
   if(old)propPeak=Math.max(propPeak,p.distanceTo(old));
   propPrior.set(m,p);
  }
 }
 const late=meshes.filter(visible).length;
 return {id,fraction,next,fps,accepted,wrist:Math.max(...peak.slice(0,2)),elbow:Math.max(...peak.slice(2,4)),head:peak[4],prop:propPeak,late};
}
test('all household activities at three stop points and both replacements',{skip},async()=>{
 const rows=[];
 for(const fps of [30,60])for(const id of ids)for(const fraction of [.25,.5,.75])
  for(const next of [id==='tv'?'read':'tv',id==='cook'?'wash':'cook'])if(!process.env.STOPCLEAN_CASE||[id,fraction,next,fps].join(':')===process.env.STOPCLEAN_CASE)rows.push(await measure(id,fraction,next,fps));
 assert.ok(rows.length>0);
 for(const r of rows.filter(r=>r.id==='tv'&&r.fps===30))
  assert.ok(r.wrist<4,`TV return at ${r.fraction} to ${r.next}: ${r.wrist} cm`);
 if(process.env.STOPCLEAN_OUTPUT)writeFileSync(process.env.STOPCLEAN_OUTPUT,JSON.stringify(rows,null,2));
 console.log('Measured',rows.length,'cases;',rows.filter(r=>r.blocked||r.accepted===false).length,'blocked');
});
