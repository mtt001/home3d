#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createNav} from '../docs/fpv_nav.js';
import {planGuide} from '../docs/dog_guide_path.js';
import {findMapPath} from '../docs/fpv_map_path.js';
import {consumeRoute} from '../docs/fpv_route.js';
import {makeDogBrain} from '../docs/dog_brain.js';

const M=JSON.parse(await readFile(new URL('../docs/model.json',import.meta.url),'utf8'));
const guideSource=await readFile(new URL('../docs/dog_guide.js',import.meta.url),'utf8');
const {createDogGuide}=await import(`data:text/javascript;base64,${Buffer.from(guideSource).toString('base64')}`);
class Element {
  constructor(){this.children=[];this.listeners={};this.attributes={};this.hidden=false;this.textContent='';}
  set innerHTML(_){this.nodes=new Map(['.dogs','.rooms','[data-status]','.cancel','.toggle','.guide-body'].map(k=>[k,new Element()]));}
  querySelector(k){return this.nodes.get(k);} setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,fn){this.listeners[k]=fn;} append(...xs){this.children.push(...xs);}
  replaceChildren(...xs){this.children=xs;} click(){this.listeners.click?.({});}
}
globalThis.document={createElement:()=>new Element()};
const items=M.furniture.map(f=>({...f})), dog=items.find(f=>f.name==='麻吉');
assert.ok(dog,'real model includes 麻吉');
const nav=createNav(M,()=>items), spawn=nav.spawn();
assert.ok(spawn&&M.rooms.find(r=>r.name==='餐廳').points,'real餐廳 and spawn exist');
const dining=M.rooms.find(r=>r.name==='餐廳');
function inside(p,poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,yi]=poly[i],[xj,yj]=poly[j];if((yi>p.y)!==(yj>p.y)&&p.x<(xj-xi)*(p.y-yi)/(yj-yi)+xi)hit=!hit;}return hit;}
function length(path){return path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-path[i].x,p.y-path[i].y),0);}
assert.ok(inside(spawn,dining.points),'FPV spawn is in/at the dining room');

for(const room of M.rooms){
  const runtime=items.map(f=>({...f})), liveDog=runtime.find(f=>f.id===dog.id);
  const brain=makeDogBrain(M,runtime), walkNav=createNav(M,()=>runtime);
  let player={x:spawn.x,y:spawn.y}, route=[],fullRoute=[],hold=false,arrived=false,canceled=0;
  const host=new Element();
  const guide=createDogGuide({host,model:M,nav:walkNav,planGuide,findMapPath,getPlayer:()=>player,getFurniture:()=>runtime,getDogBrain:()=>brain,
    onRoute:(path,_name,isHold=false)=>{route=path.map(p=>({x:p.x,y:p.y}));if(isHold)fullRoute=route.map(p=>({...p}));hold=isHold;},
    onArrive:()=>{arrived=true;},onCancel:()=>{canceled++;}});
  guide.setActive(true);const ui=host.children[0];ui.querySelector('.dogs').children.find(b=>b.textContent==='麻吉').click();
  ui.querySelector('.rooms').children.find(b=>b.textContent===room.name).click();
  assert.ok(hold&&route.length>1,`${room.name}: complete radar route is visible during dog positioning`);
  assert.ok(fullRoute.length>1,`${room.name}: guide route is retained for real-speed person consumption`);
  const initial={...player};
  const dt=1/60, maxFrames=180000;let lead=false,maxGap=0,frame=0,lastPhase='';
  function progressAt(p,path){let walked=0,best=Infinity,along=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(l||1))),x=a.x+t*dx,y=a.y+t*dy,d=Math.hypot(p.x-x,p.y-y);if(d<best){best=d;along=walked+Math.sqrt(l)*t;}walked+=Math.sqrt(l);}return along;}
  for(;frame<maxFrames&&!arrived;frame++){
    brain.update(dt);
    if(!hold&&route.length){let remaining=70*dt;const dogPose=brain.poses.find(p=>p.id===dog.id);if(fullRoute.length>1){const humanAt=progressAt(player,fullRoute),dogAt=progressAt(dogPose,fullRoute),total=length(fullRoute),limit=dogAt>=total-40?total:Math.max(0,dogAt-38);remaining=Math.min(remaining,Math.max(0,limit-humanAt));}player=consumeRoute(player,route,remaining);}
    const phase=guide.update(player,dt);lastPhase=phase;
    if(phase==='leading'||phase==='rejoining')lead=true;
    if(lead){const pg=progressAt(player,fullRoute),dg=progressAt(brain.poses.find(p=>p.id===dog.id),fullRoute),total=length(fullRoute);maxGap=Math.max(maxGap,dg-pg);assert.ok(dg-pg<=125,`${room.name}: dog stays within about 120cm lead allowance (observed ${Math.round(dg-pg)}cm)`);if(dg<total-40)assert.ok(pg<=dg-37,`${room.name}: person remains behind the dog's actual progress`);}
    if(phase===null&&canceled)break;
  }
  assert.ok(frame<maxFrames,`${room.name}: no infinite stall (phase=${lastPhase}, pathLength=${length(fullRoute)}, dogAt=${progressAt(brain.poses.find(p=>p.id===dog.id),fullRoute)}, personAt=${progressAt(player,fullRoute)}, start=${JSON.stringify(fullRoute[0])}, end=${JSON.stringify(fullRoute.at(-1))}, dog=${JSON.stringify(brain.poses.find(p=>p.id===dog.id))}, player=${JSON.stringify(player)}, hold=${hold})`);
  assert.ok(!canceled,`${room.name}: guide did not cancel`);
  assert.ok(arrived,`${room.name}: actual FPV-speed person reaches destination`);
  assert.ok(lead,`${room.name}: dog leads before person proceeds`);
  const finalDog=brain.poses.find(p=>p.id===dog.id);
  assert.ok(Math.hypot(finalDog.x-player.x,finalDog.y-player.y)<90,`${room.name}: dog stops near the arriving person`);
  assert.ok(Math.hypot(player.x-initial.x,player.y-initial.y)>0,`${room.name}: person moved`);
  guide.cancel();
}
console.log('dog guide real model: all rooms, real nav/brain, 70 cm/s person, bounded lead and arrival PASS');
