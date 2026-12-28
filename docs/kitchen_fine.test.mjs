import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {mealPlan,CARRY,liftPath} from './kitchen_dogmeal.js';
import {createBrew} from './kitchen_brew.js';
import {coffeeCorner,loadDogMeal,MEAL_SPOT} from './kitchen_coffee.js';
import {STOW,MEAL_SECONDS,SERVE_FROM} from './life_brew_schedule.js';
import {load} from '../tools/motion_fixture.mjs';
import {sculptedHands} from '../tools/hands_fixture.mjs';

const mod=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const test=mod?nodeTest:nodeTest.skip;
const T=mod&&await import(pathToFileURL(mod).href);
await loadDogMeal();
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav=createNav(model,()=>model.furniture);
const spot=id=>station(id,model.furniture,nav,nav.spawn());
const v=()=>new T.Vector3();
let mounted;
const opts=p=>({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/60});
const pose=(p,id,t)=>({...p,id,t,weight:1,choreography:true});

// A turn into the counter takes time. The parked vessels must remain on their
// supports while the avatar's heading catches up with the station heading.
test('1 brew vessels stay on their supports during the turn',()=>{
 const p=spot('brew'),scene=new T.Group(),root=new T.Group(),base=new T.Group();
 scene.add(root);root.add(base);root.position.set(p.end.x,0,p.end.y);
 root.rotation.y=-p.yaw+.8;
 const mesh=(g,geo,c,x,y,z)=>{const o=new T.Mesh(geo,new T.MeshBasicMaterial({color:c}));g.add(o);o.position.set(x,y,z);return o;};
 const cup=(g,c,x,y,z,r,h)=>mesh(g,new T.CylinderGeometry(r,r,h,12),c,x,y,z);
 const brew=createBrew(T,{base,root,left:new T.Group(),right:new T.Group(),mesh,cup},{coffeeCorner});
 const life=pose(p,'brew',0);
 const names=['life-kettle','life-brew-cone','life-brew-jar'];
 const props=names.map(n=>base.getObjectByName(n));
 const initial=props.map(()=>v());
 let gap=0;
 for(let frame=0;frame<=36;frame++){
  life.t=frame/60;
  root.rotation.y=-p.yaw+Math.sin(life.t*5)*.8;
  brew.prepare(life.t,[[],[]],null,1,life);brew();
  props.forEach((o,i)=>{
   if(!frame)o.getWorldPosition(initial[i]);
   gap=Math.max(gap,o.getWorldPosition(v()).distanceTo(initial[i]));
  });
 }
 console.log('brew vessels support error cm',gap.toFixed(3));
 assert.ok(gap<.01,'vessels move with turning body');
});

for(const [t,tool,bits] of [[8,'scissors','pieces'],[25,'jar','kibble']]){
 test('2 stopping at '+t+' s lands the last food and parks the '+tool,async()=>{
  const p=spot('bowls'),{avatar}=await load(),life=pose(p,'bowls',t);
  avatar.update({...opts(p),life});
  const food=avatar.root.getObjectByName('life-meal-'+bits),count=food.count;
  const held=avatar.root.getObjectByName('life-meal-'+tool);
  const at=()=>{const m=new T.Matrix4();food.getMatrixAt(count-1,m);return v().setFromMatrixPosition(m);};
  const first=at(),home=MEAL_SPOT[tool];
  const rest=new T.Vector3(...home).applyAxisAngle(new T.Vector3(0,1,0),p.anchor.angle||0)
    .add(new T.Vector3(p.anchor.x,p.height,p.anchor.y));
  let landed,error=0;
  for(let f=1;f<=126;f++){
   life.stow=Math.min(f/60,STOW);
   life.weight=Math.max(.01,1-Math.max(0,f/60-STOW)/.6);
   avatar.update({...opts(p),life});
   assert.equal(food.count,count,'nothing new is cut or poured');
   if(f===24)landed=at();
   if(f>=STOW*60)error=Math.max(error,held.getWorldPosition(v()).distanceTo(rest));
  }
  console.log(tool,'drop cm',first.y-landed.y,'support error cm',error);
  assert.ok(first.y-landed.y>.3&&landed.distanceTo(at())<.01,'last piece must land');
  assert.ok(error<.1,'tool must stay on the counter during fade');
  assert.equal(mealPlan(t,STOW).holds[tool],0);
 });
}

test('3 lifting and carrying both dishes clears the paper cone without a jump',async()=>{
 const p=spot('bowls'),{avatar}=await load(),life=pose(p,'bowls',36.5);
 const serve={...station('feed',model.furniture,nav,p.end,{fromKitchen:true}),id:'feed',fromKitchen:true,
  t:SERVE_FROM,carry:true,weight:1,choreography:true};
 let depth=-Infinity,when=0,step=0;
 const prev=[],a=p.anchor.angle||0,c=Math.cos(a),s=Math.sin(a),q=v();
 for(let f=0;f<=162;f++){
  life.t=36.5+f/60;
  const walking=life.t>=MEAL_SECONDS,k=Math.min(1,Math.max(0,(life.t-MEAL_SECONDS)*2));
  avatar.update({...opts(p),x:p.end.x+k*(10*Math.cos(p.yaw)-22*Math.sin(p.yaw)),
    z:p.end.y+k*(10*Math.sin(p.yaw)+22*Math.cos(p.yaw)),walking,walkDistance:k*24,life:walking?serve:life});
  avatar.root.updateMatrixWorld(true);
  const pair=[];
  if(walking)avatar.root.traverse(o=>{if(o.name==='life-served-dish')pair.push(o)});
  else for(const i of [0,1])pair.push(avatar.root.getObjectByName('life-meal-dish-'+i));
  assert.equal(pair.length,2);
  pair.forEach((dish,i)=>{
   const here=dish.getWorldPosition(v());
   if(prev[i]&&life.t>=MEAL_SECONDS)step=Math.max(step,here.distanceTo(prev[i]));
   prev[i]=here;
   dish.traverse(o=>{if(!o.isMesh||o.isInstancedMesh)return;
    const pos=o.geometry.attributes.position;
    for(let j=0;j<pos.count;j++){
     q.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld);
     const dx=q.x-p.anchor.x,dz=q.z-p.anchor.y;
     const x=dx*c-dz*s+12,z=dx*s+dz*c+3,y=q.y-p.height-14;
     const d=Math.min(y,10.65-y,2.3+3.7*Math.max(0,Math.min(1,(y-.3)/8))-Math.hypot(x,z));
     if(d>depth){depth=d;when=life.t;}
    }
   });
  });
 }
 console.log('dish into cone cm',depth.toFixed(3),'at',when.toFixed(3),'walking step',step);
 assert.ok(depth<=0,'dish intersects paper cone');
 assert.ok(step<2.5,'dish jumps at the handover');
 assert.deepEqual(liftPath([0,0,0],1,1),CARRY[1]);
});

test('4 waiting right fingertips clear the kettle wall',async()=>{
 const p=spot('brew'),{avatar}=await load(),root=avatar.root,h=mounted??=await sculptedHands(T,root);
 const life=pose(p,'brew',14);
 for(let f=0;f<840;f++){
  life.t=f/60;life.weight=Math.min(1,life.t*1.6);
  avatar.update({...opts(p),life});h.update(life,1/60,f===0);
 }
 let depth=-Infinity,when=0;
 for(let f=0;f<=138;f++){
  life.t=14+f/60;avatar.update({...opts(p),life});h.update(life,1/60,f===0);
  root.updateMatrixWorld(true);
  const kettle=root.getObjectByName('life-kettle'),n=h.mesh.geometry.attributes.position.count/2;
  for(let j=0;j<n;j++){
   const q=h.mesh.getVertexPosition(j,v()).applyMatrix4(h.mesh.matrixWorld);
   kettle.worldToLocal(q);
   const d=Math.min(4.6-Math.hypot(q.x,q.z),q.y,10-q.y);
   if(d>depth){depth=d;when=life.t;}
  }
 }
 console.log('right hand into kettle cm',depth.toFixed(3),'at',when.toFixed(3));
 assert.ok(depth<.15,'waiting fingers enter kettle wall');
});

test('5 rinsing left thumb stays beside the mouth, clear of the nose',async()=>{
 const p=spot('brush'),{avatar}=await load(),root=avatar.root,h=mounted??=await sculptedHands(T,root);
 const life=pose(p,'brush',11.4);
 for(let f=0;f<684;f++){
  life.t=f/60;life.weight=Math.min(1,life.t*1.6);
  avatar.update({...opts(p),life});h.update(life,1/60,f===0);
 }
 let noseGap=Infinity,lipGap=Infinity,wall=Infinity,contact=0;
 for(let f=0;f<=24;f++){
  life.t=11.4+f/60;avatar.update({...opts(p),life});h.update(life,1/60,f===0);
  root.updateMatrixWorld(true);
  const skin=root.getObjectByName('outfit-baked'),center=name=>{
   const part=skin.userData.parts.find(x=>x.name===name),b=new T.Box3();
   for(let j=0;j<part.vertexCount;j++)b.expandByPoint(skin.getVertexPosition(part.vertexStart+j,v()).applyMatrix4(skin.matrixWorld));
   return b.getCenter(v());
  };
  const nose=center('outfit-nose'),lip=center('outfit-lip');
  const mesh=h.mesh,si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight;
  const ids=mesh.skeleton.bones.map((b,i)=>/^hand-thumb-l-[ab]$/.test(b.name)?i:-1).filter(i=>i>=0);
  assert.equal(ids.length,2);
  let closest=Infinity;
  for(let j=0;j<si.count;j++){
   let w=0;for(let k=0;k<4;k++)if(ids.includes(si.getComponent(j,k)))w+=sw.getComponent(j,k);
   if(w<.7)continue;
   const q=mesh.getVertexPosition(j,v()).applyMatrix4(mesh.matrixWorld);
   noseGap=Math.min(noseGap,q.distanceTo(nose));lipGap=Math.min(lipGap,q.distanceTo(lip));
   root.getObjectByName('life-rinse').worldToLocal(q);
   closest=Math.min(closest,Math.max(Math.abs(q.y)-4.5,Math.hypot(q.x,q.z)-(3.33+.073*q.y)));
  }
  contact=Math.max(contact,closest);wall=Math.min(wall,closest);
 }
 console.log('thumb nearest nose/lip cm',noseGap.toFixed(3),lipGap.toFixed(3),'thumb wall',wall.toFixed(3));
 // The thumb can be beside the cheek. Check clearance from the nose and
 // contact with the tapered cup together, rather than a direction on screen.
 assert.ok(noseGap>4,'thumb must stay clear of the nose');
 assert.ok(wall>-.2&&contact<.4,'thumb rests on the outside of the cup');
});
